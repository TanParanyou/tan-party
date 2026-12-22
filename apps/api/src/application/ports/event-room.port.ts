import type { DrawResult, SocketRole, StageVote } from "@tan-party/contracts";

/** Live side of an event. Implemented by the EventRoomDO Durable Object. */
export interface EventRoomPort {
  publishDraw(eventId: string, draw: DrawResult): Promise<void>;
  /** Puts a vote category on stage. */
  publishVote(eventId: string, vote: StageVote): Promise<void>;
  publishCounts(eventId: string, counts: { total: number; checkedIn: number }): Promise<void>;
  /** Drops live control sockets, e.g. after the MC PIN was replaced. */
  disconnectControl(eventId: string): Promise<void>;
  /** Counts one attempt up front, so parallel guesses cannot slip through. False when over the limit. */
  allowAttempt(eventId: string, key: string, limit: number): Promise<boolean>;
  /** Gives the attempt back after a correct answer: a whole venue shares one Wi-Fi address. */
  refundAttempt(eventId: string, key: string): Promise<void>;
  /** Hands a verified WebSocket upgrade to the room. */
  connect(eventId: string, request: Request, role: SocketRole): Promise<Response>;
}
