import { DurableObject } from "cloudflare:workers";
import {
  clientMessageSchema,
  socketRoleSchema,
  WS_PING,
  WS_PONG,
  type DrawResult,
  type RoomState,
  type RoomStats,
  type ServerMessage,
  type SocketRole,
  type StageVote
} from "@tan-party/contracts";
import { applyClientMessage, applyDraw, applyVote, INITIAL_ROOM_STATE } from "../../application/room-reducer.js";
import { ROOM_ROLE_HEADER } from "./event-room.adapter.js";

const ATTEMPT_WINDOW_MS = 10 * 60_000;
const MAX_MESSAGE_LENGTH = 2_000;

type Counts = Omit<RoomStats, "online">;

/** One room per event. Uses WebSocket hibernation, so nothing here may rely on timers or memory. */
export class EventRoomDO extends DurableObject {
  constructor(ctx: DurableObjectState, env: object) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(WS_PING, WS_PONG));
  }

  /** Only reachable through the Worker, which verified the ticket and set the role header. */
  override async fetch(request: Request): Promise<Response> {
    const role = socketRoleSchema.parse(request.headers.get(ROOM_ROLE_HEADER));
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [role]);
    send(server, { type: "state", state: await this.state() });
    await this.broadcastStats();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const message = parseMessage(raw);
    if (!message) return send(ws, { type: "error", code: "BAD_MESSAGE" });

    const role = socketRoleSchema.parse(this.ctx.getTags(ws)[0]);
    const current = await this.state();
    const outcome = applyClientMessage(current, role, message);
    if (outcome.state !== current) await this.ctx.storage.put("state", outcome.state);
    if (outcome.toAll) this.broadcast(outcome.toAll);
    if (outcome.toStage) this.broadcast(outcome.toStage, ["STAGE"]);
    if (outcome.toSender) send(ws, outcome.toSender);
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.broadcastStats(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.broadcastStats(ws);
  }

  async publishDraw(draw: DrawResult): Promise<void> {
    const state = applyDraw(await this.state(), draw);
    await this.ctx.storage.put("state", state);
    this.broadcast({ type: "draw", state });
  }

  async publishVote(vote: StageVote): Promise<void> {
    const state = applyVote(await this.state(), vote);
    await this.ctx.storage.put("state", state);
    this.broadcast({ type: "state", state });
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
    const online = this.ctx
      .getWebSockets("GUEST")
      .filter((ws) => ws !== leaving && ws.readyState === WebSocket.OPEN).length;
    this.broadcast({ type: "stats", stats: { ...counts, online } }, ["CONTROL", "STAGE", "STAFF"]);
  }

  private broadcast(message: ServerMessage, roles?: SocketRole[]): void {
    const sockets = roles ? roles.flatMap((role) => this.ctx.getWebSockets(role)) : this.ctx.getWebSockets();
    for (const ws of sockets) send(ws, message);
  }
}

function send(ws: WebSocket, message: ServerMessage): void {
  try {
    ws.send(JSON.stringify(message));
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
