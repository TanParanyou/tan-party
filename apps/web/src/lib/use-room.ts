"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DRAW_ANIMATION_MS,
  serverMessageSchema,
  WS_PING,
  WS_PONG,
  wsTicketSchema,
  type ClientMessage,
  type PlayerView,
  type Reaction,
  type RoomState,
  type RoomStats,
  type ServerMessage
} from "@tan-party/contracts";
import { api, ApiError } from "./api";

const PING_MS = 30_000;
const MAX_RETRY_MS = 15_000;

export type RoomStatus = "connecting" | "live" | "offline" | "denied";

/** Live connection to an event. Reconnects by itself; the server resends full state each time. */
export function useRoom(
  eventId: string,
  view: "console" | "stage" | "guest",
  onSound?: (message: Extract<ServerMessage, { type: "sfx" | "sfx_stop" }>) => void,
  onReaction?: (emoji: Reaction) => void
) {
  const [player, setPlayer] = useState<PlayerView | null>(null);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [state, setState] = useState<RoomState | null>(null);
  const [stats, setStats] = useState<RoomStats | null>(null);
  /** True while names must stay hidden behind the draw animation. */
  const [isDrawing, setIsDrawing] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const onSoundRef = useRef(onSound);
  onSoundRef.current = onSound;
  const onReactionRef = useRef(onReaction);
  onReactionRef.current = onReaction;

  useEffect(() => {
    let stopped = false;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout>;
    let drawTimer: ReturnType<typeof setTimeout>;
    let answered = true;

    const retry = () => {
      if (stopped) return;
      setStatus("offline");
      // Jitter keeps a whole room of phones from reconnecting in the same instant
      const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt++) * (0.5 + Math.random() / 2);
      retryTimer = setTimeout(() => void connect(), delay);
    };

    const handle = (message: ServerMessage) => {
      switch (message.type) {
        case "draw":
          setState(message.state);
          setIsDrawing(true);
          clearTimeout(drawTimer);
          drawTimer = setTimeout(() => setIsDrawing(false), DRAW_ANIMATION_MS);
          break;
        case "state":
          setState(message.state);
          break;
        case "stats":
          setStats(message.stats);
          break;
        case "sfx":
        case "sfx_stop":
          onSoundRef.current?.(message);
          break;
        case "reaction":
          onReactionRef.current?.(message.emoji);
          break;
        case "player":
          setPlayer(message.player);
          break;
        case "refresh": {
          const prefix = `/v1/events/${eventId}/live/${message.topic}`;
          void queryClient.invalidateQueries({
            predicate: (query) => String(query.queryKey[0]).startsWith(prefix)
          });
          break;
        }
        case "error":
          console.warn("room rejected a message:", message.code);
      }
    };

    const connect = async () => {
      let ticket: string;
      try {
        const response = await api("POST", `/v1/events/${eventId}/ws-ticket/${view}`);
        ticket = wsTicketSchema.parse(response).ticket;
      } catch (error) {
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
        attempt = 0;
        answered = true;
        setStatus("live");
      };
      socket.onmessage = ({ data }) => {
        answered = true;
        if (data === WS_PONG) return;
        const parsed = serverMessageSchema.safeParse(JSON.parse(String(data)));
        if (parsed.success) handle(parsed.data);
      };
      socket.onclose = () => {
        if (socketRef.current === socket) retry();
      };
    };

    // A silent socket (Wi-Fi dropped) never fires onclose, so an unanswered ping closes it
    const pingTimer = setInterval(() => {
      const socket = socketRef.current;
      if (socket?.readyState !== WebSocket.OPEN) return;
      if (!answered) {
        socketRef.current = null;
        socket.close();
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
      clearTimeout(drawTimer);
      clearInterval(pingTimer);
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
    };
  }, [eventId, view, queryClient]);

  const send = useCallback((message: ClientMessage) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(message));
    }
  }, []);

  return { status, state, stats, isDrawing, player, send };
}
