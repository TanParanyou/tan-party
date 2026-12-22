import type {
  ClientMessage,
  DrawResult,
  RoomState,
  ServerMessage,
  SocketRole,
  StageVote
} from "@tan-party/contracts";

export const INITIAL_ROOM_STATE: RoomState = {
  scene: "welcome",
  prize: null,
  draw: null,
  vote: null,
  karaoke: null,
  wallHidden: false,
  bgm: null,
  game: null,
  scores: null,
  cueId: null
};

export interface RoomOutcome {
  state: RoomState;
  /** Sent to everyone, or only to the projector for sounds. */
  toAll?: ServerMessage;
  toStage?: ServerMessage;
  toSender?: ServerMessage;
}

/** Pure room rules, kept out of the Durable Object so they can be tested directly. */
export function applyClientMessage(state: RoomState, role: SocketRole, message: ClientMessage): RoomOutcome {
  if (role !== "CONTROL") return { state, toSender: { type: "error", code: "FORBIDDEN" } };

  switch (message.type) {
    case "scene_change":
      return withState({ ...state, scene: message.scene });
    case "prize_select":
      // Choosing the next prize clears the previous winners from the stage
      return withState({ ...state, prize: message.prize, draw: null });
    case "soundboard_trigger":
      return { state, toStage: { type: "sfx", sfxId: message.sfxId, volume: message.volume } };
    case "soundboard_stop":
      return { state, toStage: { type: "sfx_stop" } };
    case "bgm":
      return withState({
        ...state,
        bgm: message.soundId ? { soundId: message.soundId, volume: message.volume } : null
      });
    default:
      // Guest messages; a console never sends them
      return { state };
  }
}

export function applyDraw(state: RoomState, draw: DrawResult): RoomState {
  return {
    ...state,
    scene: "draw",
    prize: { id: draw.prizeId, name: draw.prizeName, animation: draw.animation, photoId: draw.photoId },
    draw
  };
}

export function applyVote(state: RoomState, vote: StageVote): RoomState {
  return { ...state, scene: "vote", vote };
}

function withState(state: RoomState): RoomOutcome {
  return { state, toAll: { type: "state", state } };
}
