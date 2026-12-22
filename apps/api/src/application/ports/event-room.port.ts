import type {
  DrawResult,
  GameCommand,
  GameView,
  QuizQuestion,
  RoomState,
  SocketRole,
  StageVote
} from "@tan-party/contracts";

/** The guest behind a socket, signed into the WebSocket ticket. */
export interface RoomPlayer {
  id: string;
  name: string;
  table: string | null;
  department: string | null;
}

export type RoomTopic = "songs" | "wall" | "sounds";

/** Live side of an event. Implemented by the EventRoomDO Durable Object. */
export interface EventRoomPort {
  publishDraw(eventId: string, draw: DrawResult): Promise<void>;
  /** Puts a vote category on stage. */
  publishVote(eventId: string, vote: StageVote): Promise<void>;
  /** Updates the karaoke queue or the wall switch without changing the scene. */
  patchState(eventId: string, patch: Partial<Pick<RoomState, "karaoke" | "wallHidden">>): Promise<void>;
  notify(eventId: string, topic: RoomTopic): Promise<void>;
  /** Runs one MC game command. Returns the game after it, or the one that just ended. */
  game(eventId: string, command: GameCommand, question?: QuizQuestion): Promise<GameView | null>;
  publishCounts(eventId: string, counts: { total: number; checkedIn: number }): Promise<void>;
  /** Drops live control sockets, e.g. after the MC PIN was replaced. */
  disconnectControl(eventId: string): Promise<void>;
  /** Counts one attempt up front, so parallel guesses cannot slip through. False when over the limit. */
  allowAttempt(eventId: string, key: string, limit: number): Promise<boolean>;
  /** Gives the attempt back after a correct answer: a whole venue shares one Wi-Fi address. */
  refundAttempt(eventId: string, key: string): Promise<void>;
  /** Hands a verified WebSocket upgrade to the room. */
  connect(eventId: string, request: Request, role: SocketRole, player?: RoomPlayer): Promise<Response>;
}
