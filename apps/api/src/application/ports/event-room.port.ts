import type {
  DrawResult,
  GameCommand,
  GameView,
  NewLogEntry,
  PersonScore,
  QuizQuestion,
  RoomState,
  ServerMessage,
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

export type RoomTopic = "songs" | "wall" | "sounds" | "backdrops" | "cues" | "contest";

/** What the API may change in the room directly. */
export type RoomPatch = Partial<
  Pick<RoomState, "karaoke" | "wallHidden" | "scene" | "prize" | "draw" | "cueId">
>;

export interface PointAward {
  player: RoomPlayer;
  points: number;
  /** The same key never earns twice. */
  key: string;
}

/** One changed list row, for guest phones that keep the list in memory. */
export type GuestUpdate = Extract<ServerMessage, { type: "wall_post" | "wall_remove" | "song" | "song_remove" }>;

/** Live side of an event. Implemented by the EventRoomDO Durable Object. */
export interface EventRoomPort {
  publishDraw(eventId: string, draw: DrawResult): Promise<void>;
  /** Puts a vote category on stage. */
  publishVote(eventId: string, vote: StageVote): Promise<void>;
  patchState(eventId: string, patch: RoomPatch): Promise<void>;
  /** Tells team screens to read a list again. */
  notify(eventId: string, topic: RoomTopic): Promise<void>;
  /** Adds a line to the live event log. */
  log(eventId: string, entry: NewLogEntry): Promise<void>;
  tellGuests(eventId: string, update: GuestUpdate): Promise<void>;
  award(eventId: string, award: PointAward): Promise<void>;
  /** Everyone with party points, best first. */
  scores(eventId: string): Promise<PersonScore[]>;
  /** Simulated guests of a rehearsal: they play by themselves. */
  setBots(eventId: string, bots: RoomPlayer[]): Promise<void>;
  /** Forgets everything about a deleted event. */
  destroy(eventId: string): Promise<void>;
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
