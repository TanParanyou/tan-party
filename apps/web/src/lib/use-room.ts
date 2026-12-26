"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DRAW_ANIMATION_MS,
  REVEAL_STEP_MS,
  serverMessageSchema,
  WS_PING,
  WS_PONG,
  wsTicketSchema,
  MAX_LOG_ENTRIES,
  type ClientMessage,
  type LogEntry,
  type PlayerView,
  type Points,
  type Reaction,
  type RoomState,
  type RoomStats,
  type ServerMessage,
  type Song,
  type StageFx,
  type WallPost
} from "@tan-party/contracts";
import { api, ApiError } from "./api";
import { syncClock } from "./clock";
import { livePath, mergePost, mergeSong } from "./live";
import { useI18n } from "./i18n";
import { toast } from "@/components/ui/Toast";

const PING_MS = 30_000;
/** How long a phone that was just unlocked waits before it stops trusting its old connection. */
const WAKE_CHECK_MS = 3_000;
const MAX_RETRY_MS = 15_000;

export type RoomStatus = "connecting" | "live" | "offline" | "denied";

/** Live connection to an event. Reconnects by itself; the server resends full state each time. */
export function useRoom(
  eventId: string,
  view: "console" | "stage" | "guest",
  onSound?: (message: Extract<ServerMessage, { type: "sfx" | "sfx_stop" }>) => void,
  onReaction?: (emoji: Reaction) => void,
  onFx?: (fx: StageFx) => void
) {
  const { t } = useI18n();
  const [player, setPlayer] = useState<PlayerView | null>(null);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [state, setState] = useState<RoomState | null>(null);
  const [stats, setStats] = useState<RoomStats | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [points, setPoints] = useState<Points | null>(null);
  const [connKey, setConnKey] = useState(0);
  /** How many winners of the running draw may be seen. A draw that was not watched live hides none. */
  const [revealed, setRevealed] = useState(Infinity);
  const isDrawing = revealed < (state?.draw?.winners.length ?? 0);
  const socketRef = useRef<WebSocket | null>(null);
  const onSoundRef = useRef(onSound);
  onSoundRef.current = onSound;
  const onReactionRef = useRef(onReaction);
  onReactionRef.current = onReaction;
  const onFxRef = useRef(onFx);
  onFxRef.current = onFx;
  const roomMessagesRef = useRef({ rejected: t.room.rejected, rateLimited: t.room.rateLimited });
  roomMessagesRef.current = { rejected: t.room.rejected, rateLimited: t.room.rateLimited };

  useEffect(() => {
    let stopped = false;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout>;
    let drawTimers: ReturnType<typeof setTimeout>[] = [];
    let wakeTimer: ReturnType<typeof setTimeout>;
    let answered = true;
    let isConnecting = false;
    let hasConnected = false;
    let isFresh = true;

    const retry = () => {
      if (stopped) return;
      setStatus("offline");
      // Jitter keeps a whole room of phones from reconnecting in the same instant
      const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt++) * (0.5 + Math.random() / 2);
      retryTimer = setTimeout(() => void connect(), delay);
    };

    const wallKey = `${livePath(eventId)}/wall`;
    const songsKey = `${livePath(eventId)}/songs`;
    const contestPath = `/v1/events/${eventId}/contest`;
    const refresh = (prefix: string) =>
      void queryClient.invalidateQueries({ predicate: (query) => String(query.queryKey[0]).startsWith(prefix) });

    const handle = (message: ServerMessage) => {
      if ((message.type === "state" || message.type === "draw") && message.now !== undefined) {
        syncClock(message.now, isFresh);
        isFresh = false;
      }
      switch (message.type) {
        case "draw":
          setState(message.state);
          setRevealed(0);
          drawTimers.forEach(clearTimeout);
          drawTimers = (message.state.draw?.winners ?? []).map((_, i) =>
            setTimeout(() => setRevealed(i + 1), DRAW_ANIMATION_MS + i * REVEAL_STEP_MS)
          );
          break;
        case "state":
          setState(message.state);
          break;
        case "stats":
          setStats(message.stats);
          break;
        case "log":
          // The whole log comes again after a reconnect
          setLog((known) => {
            const added = new Set(message.entries.map(({ id }) => id));
            return [...message.entries, ...known.filter(({ id }) => !added.has(id))].slice(0, MAX_LOG_ENTRIES);
          });
          break;
        case "sfx":
        case "sfx_stop":
          onSoundRef.current?.(message);
          break;
        case "fx":
          onFxRef.current?.(message.fx);
          break;
        case "reaction":
          onReactionRef.current?.(message.emoji);
          break;
        case "player":
          setPlayer(message.player);
          break;
        case "points":
          setPoints(message.points);
          break;
        // One changed row, so a room full of phones never reads the whole list at once
        case "wall_post":
          queryClient.setQueryData<WallPost[]>([wallKey], (posts) => posts && mergePost(posts, message.post));
          break;
        case "wall_remove":
          queryClient.setQueryData<WallPost[]>([wallKey], (posts) => posts?.filter(({ id }) => id !== message.id));
          break;
        case "song":
          queryClient.setQueryData<Song[]>([songsKey], (songs) => songs && mergeSong(songs, message.song));
          break;
        case "song_remove":
          queryClient.setQueryData<Song[]>([songsKey], (songs) => songs?.filter(({ id }) => id !== message.id));
          break;
        case "refresh":
          refresh(message.topic === "contest" ? contestPath : `${livePath(eventId)}/${message.topic}`);
          break;
        case "error":
          toast(roomMessagesRef.current.rejected);
          break;
      }
    };

    const connect = async () => {
      if (isConnecting) return;
      isConnecting = true;
      let ticket: string;
      try {
        const response = await api("POST", `/v1/events/${eventId}/ws-ticket/${view}`);
        ticket = wsTicketSchema.parse(response).ticket;
      } catch (error) {
        isConnecting = false;
        if (stopped) return;
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) setStatus("denied");
        else retry();
        return;
      }
      if (stopped) return;
      const origin = process.env.NEXT_PUBLIC_WS_ORIGIN ?? "ws://127.0.0.1:8790";
      const socket = new WebSocket(`${origin}/v1/events/${eventId}/ws?ticket=${ticket}`);
      socketRef.current = socket;
      socket.onopen = () => {
        isConnecting = false;
        attempt = 0;
        answered = true;
        isFresh = true;
        // Whatever changed while this screen was away was not sent to it
        if (hasConnected) refresh(livePath(eventId));
        if (hasConnected && view === "console") refresh(contestPath);
        hasConnected = true;
        setStatus("live");
      };
      socket.onmessage = ({ data }) => {
        answered = true;
        if (data === WS_PONG) return;
        const parsed = serverMessageSchema.safeParse(JSON.parse(String(data)));
        if (parsed.success) handle(parsed.data);
      };
      socket.onclose = () => {
        if (socketRef.current !== socket) return;
        isConnecting = false;
        retry();
      };
    };

    const drop = (socket: WebSocket) => {
      socketRef.current = null;
      socket.close();
    };

    /** A phone that was locked or changed network: check now instead of waiting for the next ping. */
    const wake = () => {
      if (document.visibilityState !== "visible" || stopped) return;
      const socket = socketRef.current;
      if (socket?.readyState !== WebSocket.OPEN) {
        clearTimeout(retryTimer);
        attempt = 0;
        void connect();
        return;
      }
      answered = false;
      socket.send(WS_PING);
      clearTimeout(wakeTimer);
      wakeTimer = setTimeout(() => {
        if (answered || socketRef.current !== socket) return;
        drop(socket);
        setStatus("offline");
        void connect();
      }, WAKE_CHECK_MS);
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);

    // A silent socket (Wi-Fi dropped) never fires onclose, so an unanswered ping closes it
    const pingTimer = setInterval(() => {
      const socket = socketRef.current;
      if (socket?.readyState !== WebSocket.OPEN) return;
      if (!answered) {
        drop(socket);
        retry();
        return;
      }
      answered = false;
      socket.send(WS_PING);
    }, PING_MS);

    void connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearTimeout(wakeTimer);
      drawTimers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      clearInterval(pingTimer);
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
    };
  }, [eventId, view, queryClient, connKey]);

  /** False when there is no connection, so a tap that went nowhere is not shown as done. */
  const send = useCallback((message: ClientMessage): boolean => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return false;
    socketRef.current.send(JSON.stringify(message));
    return true;
  }, []);

  const reconnect = useCallback(() => {
    setStatus("connecting");
    setConnKey((n) => n + 1);
  }, []);

  return useMemo(
    () => ({ status, state, stats, log, isDrawing, revealed, player, points, send, reconnect }),
    [status, state, stats, log, isDrawing, revealed, player, points, send, reconnect]
  );
}
