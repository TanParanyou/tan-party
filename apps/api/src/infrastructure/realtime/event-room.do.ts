import { DurableObject } from "cloudflare:workers";
import {
  clientMessageSchema,
  MAX_LOG_ENTRIES,
  socketRoleSchema,
  WS_PING,
  WS_PONG,
  type DrawResult,
  type GameCommand,
  type GameView,
  type LogEntry,
  type NewLogEntry,
  type PersonScore,
  type QuizQuestion,
  type RoomState,
  type RoomStats,
  type ServerMessage,
  type SocketRole,
  type StageVote
} from "@tan-party/contracts";
import { applyClientMessage, applyDraw, applyVote, INITIAL_ROOM_STATE } from "../../application/room-reducer.js";
import type { GuestUpdate, PointAward, RoomPatch, RoomPlayer, RoomTopic } from "../../application/ports/event-room.port.js";
import { ROOM_PLAYER_HEADER, ROOM_ROLE_HEADER } from "./event-room.adapter.js";
import { RoomGames, type Attachment } from "./room-games.js";
import { RoomScores } from "./room-scores.js";

const ATTEMPT_WINDOW_MS = 10 * 60_000;
const MAX_MESSAGE_LENGTH = 2_000;
const REACTION_GAP_MS = 800;
const EVENT_DELETED = 4004;
/** Browsers slow a background tab to one ping a minute; past this the screen is really gone. */
const STAGE_SILENT_MS = 150_000;
const TEAM: SocketRole[] = ["CONTROL", "STAGE", "STAFF"];

type Counts = Omit<RoomStats, "online" | "stages">;

/** One room per event. Uses WebSocket hibernation, so nothing here may rely on timers or memory. */
export class EventRoomDO extends DurableObject {
  private readonly scores = new RoomScores(this.ctx.storage);
  private readonly games = new RoomGames(this.ctx, {
    load: async () => (await this.state()).game,
    save: async (game, show) => {
      const state = await this.state();
      const scene = show ? "game" : !game && state.scene === "game" ? "welcome" : state.scene;
      await this.ctx.storage.put("state", { ...state, scene, game });
      await this.logChanges(state, { ...state, scene });
    },
    push: async (everyone) =>
      this.broadcast({ type: "state", state: await this.state() }, everyone ? undefined : TEAM),
    award: (awards) => this.award(awards)
  });

  constructor(ctx: DurableObjectState, env: object) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(WS_PING, WS_PONG));
  }

  /** Only reachable through the Worker, which verified the ticket and set the role header. */
  override async fetch(request: Request): Promise<Response> {
    const role = socketRoleSchema.parse(request.headers.get(ROOM_ROLE_HEADER));
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [role]);
    const player = request.headers.get(ROOM_PLAYER_HEADER);
    if (role === "GUEST" && player) {
      // Only the Worker sets this header, from a signed ticket
      server.serializeAttachment({ player: JSON.parse(decodeURIComponent(player)) as RoomPlayer });
    }
    send(server, { type: "state", state: await this.state() });
    if (role === "CONTROL") send(server, { type: "log", entries: await this.entries() });
    if (role === "STAGE") await this.log({ kind: "stage_on" });
    if (role === "GUEST") {
      await this.games.tell(server);
      await this.tellPoints([server]);
    }
    await this.broadcastStats();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const message = parseMessage(raw);
    if (!message) return send(ws, { type: "error", code: "BAD_MESSAGE" });

    const role = socketRoleSchema.parse(this.ctx.getTags(ws)[0]);
    if (role === "GUEST") {
      if (message.type === "shake_batch" || message.type === "answer" || message.type === "bingo_claim") {
        return this.games.play(ws, message);
      }
      if (message.type === "reaction") return this.react(ws, message.emoji);
    }
    const current = await this.state();
    const outcome = applyClientMessage(current, role, message);
    if (outcome.state !== current) await this.publish(outcome.state);
    if (outcome.toStage) this.broadcast(outcome.toStage, ["STAGE"]);
    if (outcome.toVisuals) {
      this.broadcast(outcome.toVisuals, ["STAGE", "CONTROL"]);
      if (outcome.toVisuals.type === "fx") await this.log({ kind: "fx", text: outcome.toVisuals.fx });
    }
    if (outcome.toSender) send(ws, outcome.toSender);
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    // Writing now would bring back the storage of an event that was just deleted
    if (code !== EVENT_DELETED) await this.leave(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.leave(ws);
  }

  private async leave(ws: WebSocket): Promise<void> {
    await this.games.leave(ws);
    if (this.ctx.getTags(ws)[0] === "STAGE") await this.log({ kind: "stage_off" });
    await this.broadcastStats(ws);
  }

  async publishDraw(draw: DrawResult): Promise<void> {
    const state = applyDraw(await this.state(), draw);
    await this.ctx.storage.put("state", state);
    // The prize only: the names must not be read here before the reel stops
    await this.log({ kind: "draw", text: draw.prizeName });
    this.broadcast({ type: "draw", state });
  }

  async publishVote(vote: StageVote): Promise<void> {
    await this.publish(applyVote(await this.state(), vote));
  }

  async patchState(patch: RoomPatch): Promise<void> {
    const before = await this.state();
    const state = { ...before, ...patch };
    // An upvote far down the queue changes nothing on stage, so 500 phones need not hear of it
    if (JSON.stringify(state) !== JSON.stringify(before)) await this.publish(state);
  }

  private async publish(next: RoomState): Promise<void> {
    const before = await this.state();
    const state = { ...next, scores: next.scene === "scores" ? await this.scores.board() : null };
    await this.ctx.storage.put("state", state);
    this.broadcast({ type: "state", state });
    await this.logChanges(before, state);
  }

  private async logChanges(before: RoomState, after: RoomState): Promise<void> {
    if (before.scene !== after.scene) await this.log({ kind: "scene", text: after.scene });
    if (before.wallHidden !== after.wallHidden) {
      await this.log({ kind: after.wallHidden ? "wall_hidden" : "wall_shown" });
    }
    if (after.announcement && after.announcement.id !== before.announcement?.id) {
      await this.log({ kind: "announcement", text: after.announcement.text });
    }
    if (JSON.stringify(before.backdrop) !== JSON.stringify(after.backdrop)) {
      await this.log({ kind: "backdrop", text: after.backdrop?.name || after.backdrop?.preset || "none" });
    }
    if (before.blackout !== after.blackout) {
      await this.log({ kind: "fx", text: after.blackout ? "blackout_on" : "blackout_off" });
    }
  }

  async log({ kind, text = "", actor = null }: NewLogEntry): Promise<void> {
    const entry: LogEntry = { id: crypto.randomUUID(), at: Date.now(), kind, text, actor };
    await this.ctx.storage.put("log", [entry, ...(await this.entries())].slice(0, MAX_LOG_ENTRIES));
    this.broadcast({ type: "log", entries: [entry] }, ["CONTROL"]);
  }

  private async entries(): Promise<LogEntry[]> {
    return (await this.ctx.storage.get<LogEntry[]>("log")) ?? [];
  }

  async tellGuests(update: GuestUpdate): Promise<void> {
    this.broadcast(update, ["GUEST"]);
  }

  async award(awards: PointAward[]): Promise<void> {
    const changed = new Set(await this.scores.award(awards));
    if (changed.size === 0) return;
    // After a game everyone's place may have moved; a single vote only updates the voter
    const everyone = awards.length > 1;
    await this.tellPoints(
      this.ctx.getWebSockets("GUEST").filter((ws) => everyone || changed.has(playerOf(ws)?.id ?? ""))
    );
    const state = await this.state();
    if (state.scene === "scores") await this.publish(state);
  }

  async scoreList(): Promise<PersonScore[]> {
    return this.scores.list();
  }

  async setBots(bots: RoomPlayer[]): Promise<void> {
    await this.ctx.storage.put("bots", bots);
  }

  async destroy(): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) ws.close(EVENT_DELETED, "event deleted");
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  private async tellPoints(sockets: WebSocket[]): Promise<void> {
    const points = await this.scores.pointsOf(sockets.flatMap((ws) => playerOf(ws)?.id ?? []));
    for (const ws of sockets) {
      const mine = points.get(playerOf(ws)?.id ?? "");
      if (mine) send(ws, { type: "points", points: mine });
    }
  }

  /** Team screens only: 500 phones reading a list at once would be a stampede. */
  async notify(topic: RoomTopic): Promise<void> {
    this.broadcast({ type: "refresh", topic }, TEAM);
  }

  async game(command: GameCommand, question?: QuizQuestion): Promise<GameView | null> {
    return this.games.command(command, question);
  }

  override async alarm(): Promise<void> {
    await this.games.alarm();
  }

  private react(ws: WebSocket, emoji: Extract<ServerMessage, { type: "reaction" }>["emoji"]): void {
    const attachment: Attachment | null = ws.deserializeAttachment();
    if (!attachment || Date.now() - (attachment.reactedAt ?? 0) < REACTION_GAP_MS) return;
    ws.serializeAttachment({ ...attachment, reactedAt: Date.now() });
    this.broadcast({ type: "reaction", emoji }, ["STAGE", "CONTROL"]);
  }

  async publishCounts(counts: Counts): Promise<void> {
    await this.ctx.storage.put("counts", counts);
    await this.broadcastStats();
  }

  async disconnectControl(): Promise<void> {
    for (const ws of this.ctx.getWebSockets("CONTROL")) ws.close(4001, "access changed");
  }

  async allowAttempt(key: string, limit: number): Promise<boolean> {
    const now = Date.now();
    const saved = await this.ctx.storage.get<{ count: number; resetAt: number }>(`attempt:${key}`);
    const entry = saved && saved.resetAt > now ? saved : { count: 0, resetAt: now + ATTEMPT_WINDOW_MS };
    if (entry.count >= limit) return false;
    await this.ctx.storage.put(`attempt:${key}`, { ...entry, count: entry.count + 1 });
    return true;
  }

  async refundAttempt(key: string): Promise<void> {
    const saved = await this.ctx.storage.get<{ count: number; resetAt: number }>(`attempt:${key}`);
    if (saved) await this.ctx.storage.put(`attempt:${key}`, { ...saved, count: Math.max(0, saved.count - 1) });
  }

  private async state(): Promise<RoomState> {
    // Merged so rooms saved before a field existed still have it
    return { ...INITIAL_ROOM_STATE, ...(await this.ctx.storage.get<RoomState>("state")) };
  }

  /** Guests do not need live counts; skipping them keeps a 500-person check-in rush cheap. */
  private async broadcastStats(leaving?: WebSocket): Promise<void> {
    const counts = (await this.ctx.storage.get<Counts>("counts")) ?? { checkedIn: 0, total: 0 };
    const open = (role: SocketRole) =>
      this.ctx.getWebSockets(role).filter((ws) => ws !== leaving && ws.readyState === WebSocket.OPEN);
    const online = open("GUEST").length;
    const heardSince = Date.now() - STAGE_SILENT_MS;
    const stages = open("STAGE").filter(
      (ws) => (this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? Infinity) > heardSince
    ).length;
    this.broadcast({ type: "stats", stats: { ...counts, online, stages } }, ["CONTROL", "STAGE", "STAFF"]);
  }

  private broadcast(message: ServerMessage, roles?: SocketRole[]): void {
    const sockets = roles ? roles.flatMap((role) => this.ctx.getWebSockets(role)) : this.ctx.getWebSockets();
    const text = encode(message);
    for (const ws of sockets) send(ws, text);
  }
}

function playerOf(ws: WebSocket): RoomPlayer | undefined {
  const attachment: Attachment | null = ws.deserializeAttachment();
  return attachment?.player;
}

/** State carries the server's time, so every screen counts down by the same clock. */
const encode = (message: ServerMessage): string =>
  JSON.stringify(message.type === "state" || message.type === "draw" ? { ...message, now: Date.now() } : message);

function send(ws: WebSocket, message: ServerMessage | string): void {
  try {
    ws.send(typeof message === "string" ? message : encode(message));
  } catch {
    // The socket is already closing; webSocketClose updates the counts
  }
}

function parseMessage(raw: string | ArrayBuffer) {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_LENGTH) return null;
  try {
    const parsed = clientMessageSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
