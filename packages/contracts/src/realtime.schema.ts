import { z } from "zod";
import { stageVoteSchema } from "./contest.schema.js";
import { drawAnimationSchema, drawResultSchema } from "./draw.schema.js";
import {
  backdropPresetSchema,
  gameViewSchema,
  MAX_SHAKES_PER_BATCH,
  playerViewSchema,
  pointsSchema,
  reactionSchema,
  scoreboardSchema,
  sharedSongSchema,
  stageKaraokeSchema,
  wallPostSchema
} from "./live.schema.js";
import { localizedTextSchema } from "./localized-text.js";

/** Grows with each module; only scenes the Big Screen can actually render belong here. */
export const sceneSchema = z.enum(["welcome", "draw", "vote", "karaoke", "wall", "game", "scores"]);
export type Scene = z.infer<typeof sceneSchema>;

export const sfxIdSchema = z.enum([
  "drumroll",
  "fanfare",
  "airhorn",
  "applause",
  "badumtss",
  "wrong",
  "countdown",
  "popcheer"
]);
export type SfxId = z.infer<typeof sfxIdSchema>;

export const announcementSchema = z.object({
  id: z.string(),
  text: z.string().trim().min(1).max(200),
  expiresAt: z.number().nullable().default(null)
});
export type Announcement = z.infer<typeof announcementSchema>;

export const stageFxSchema = z.enum(["confetti", "flash", "pulse"]);
export type StageFx = z.infer<typeof stageFxSchema>;

export const stageBackdropSchema = z.object({
  mode: z.enum(["preset", "image", "video", "youtube"]),
  preset: backdropPresetSchema.default("none"),
  itemId: z.string().nullable().default(null),
  videoId: z.string().nullable().default(null),
  name: z.string().max(80).default(""),
  dim: z.number().int().min(0).max(90).default(40),
  blur: z.number().int().min(0).max(20).default(0)
});
export type StageBackdrop = z.infer<typeof stageBackdropSchema>;

export const roomStateSchema = z.object({
  scene: sceneSchema,
  /** Prize shown on stage before the draw starts. */
  prize: z
    .object({
      id: z.string(),
      name: localizedTextSchema,
      animation: drawAnimationSchema,
      photoId: z.string().nullable().default(null)
    })
    .nullable(),
  draw: drawResultSchema.nullable(),
  vote: stageVoteSchema.nullable(),
  karaoke: stageKaraokeSchema.nullable(),
  /** Panic button: takes every post off the big screen at once. */
  wallHidden: z.boolean(),
  bgm: z.object({ soundId: z.string(), volume: z.number() }).nullable(),
  game: gameViewSchema.nullable(),
  /** Filled only while the scores are on stage. */
  scores: scoreboardSchema.nullable().default(null),
  /** The step of the run of show that was started last. */
  cueId: z.string().nullable().default(null),
  /** Live announcement banner pinned or timed across the big screen and phones. */
  announcement: announcementSchema.nullable().default(null),
  /** Stage background layer: built-in preset, uploaded image/video, or YouTube loop. */
  backdrop: stageBackdropSchema.nullable().default(null),
  /** Instant blackout overlay on the big screen. */
  blackout: z.boolean().default(false)
});
export type RoomState = z.infer<typeof roomStateSchema>;

export const roomStatsSchema = z.object({
  online: z.number().int(),
  checkedIn: z.number().int(),
  total: z.number().int(),
  /** Big screens connected right now. */
  stages: z.number().int().default(0)
});
export type RoomStats = z.infer<typeof roomStatsSchema>;

/** What happened tonight, newest first. Kept in the room, not the database: it is only read live. */
export const MAX_LOG_ENTRIES = 100;
export const logEntrySchema = z.object({
  id: z.string(),
  at: z.number(),
  kind: z.enum([
    "scene",
    "cue",
    "draw",
    "game",
    "checkin",
    "approved",
    "rejected",
    "staff_in",
    "stage_on",
    "stage_off",
    "wall_hidden",
    "wall_shown",
    "announcement",
    "backdrop",
    "fx"
  ]),
  /** A name or title. For scene, game and staff_in it is the key of a translated label. */
  text: z.union([z.string(), localizedTextSchema]).default(""),
  actor: z.string().nullable().default(null)
});
export type LogEntry = z.infer<typeof logEntrySchema>;
export type NewLogEntry = Pick<LogEntry, "kind"> & Partial<Pick<LogEntry, "text" | "actor">>;

export const socketRoleSchema = z.enum(["CONTROL", "STAGE", "STAFF", "GUEST"]);
/** CONTROL: MC or organizer. STAGE: projector, receive-only. STAFF: other helpers. */
export type SocketRole = z.infer<typeof socketRoleSchema>;

/** Kept as raw strings so the Durable Object answers them without waking from hibernation. */
export const WS_PING = "ping";
export const WS_PONG = "pong";

/** A built-in effect, or the id of an uploaded one. */
export const soundRefSchema = z.union([sfxIdSchema, z.string().uuid()]);
export type SoundRef = z.infer<typeof soundRefSchema>;

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("scene_change"), scene: sceneSchema }),
  z.object({
    type: z.literal("prize_select"),
    prize: z.object({
      id: z.string().uuid(),
      name: localizedTextSchema,
      animation: drawAnimationSchema,
      photoId: z.string().uuid().nullable().default(null)
    })
  }),
  z.object({
    type: z.literal("soundboard_trigger"),
    sfxId: soundRefSchema,
    volume: z.number().min(0).max(1)
  }),
  z.object({ type: z.literal("soundboard_stop") }),
  z.object({
    type: z.literal("bgm"),
    soundId: z.string().uuid().nullable(),
    volume: z.number().min(0).max(1)
  }),
  z.object({
    type: z.literal("announce"),
    text: z.string().trim().min(1).max(200),
    seconds: z.number().int().min(0).max(300).optional()
  }),
  z.object({ type: z.literal("announce_clear") }),
  z.object({ type: z.literal("backdrop_set"), backdrop: stageBackdropSchema.nullable() }),
  z.object({ type: z.literal("fx_trigger"), fx: stageFxSchema }),
  z.object({ type: z.literal("blackout"), active: z.boolean() }),
  /* Guest phones */
  z.object({ type: z.literal("reaction"), emoji: reactionSchema }),
  z.object({
    type: z.literal("shake_batch"),
    gameId: z.string(),
    count: z.number().int().min(1).max(MAX_SHAKES_PER_BATCH)
  }),
  z.object({ type: z.literal("answer"), gameId: z.string(), option: z.number().int().min(0).max(3) }),
  z.object({ type: z.literal("bingo_claim"), gameId: z.string() })
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

export const serverMessageSchema = z.discriminatedUnion("type", [
  /** now is the server's clock: phones with a wrong clock still count down together. */
  z.object({ type: z.literal("state"), state: roomStateSchema, now: z.number().optional() }),
  z.object({ type: z.literal("draw"), state: roomStateSchema, now: z.number().optional() }),
  z.object({ type: z.literal("stats"), stats: roomStatsSchema }),
  /** The whole log when a console connects, then one new entry at a time. */
  z.object({ type: z.literal("log"), entries: z.array(logEntrySchema) }),
  z.object({ type: z.literal("sfx"), sfxId: soundRefSchema, volume: z.number() }),
  z.object({ type: z.literal("fx"), fx: stageFxSchema }),
  z.object({ type: z.literal("reaction"), emoji: reactionSchema }),
  z.object({ type: z.literal("player"), player: playerViewSchema }),
  /** Tells team screens to read a list again, instead of polling it. */
  z.object({
    type: z.literal("refresh"),
    topic: z.enum(["songs", "wall", "sounds", "backdrops", "cues", "contest"])
  }),
  /* One changed row for guest phones: 500 of them must not all read the list again */
  z.object({ type: z.literal("wall_post"), post: wallPostSchema }),
  z.object({ type: z.literal("wall_remove"), id: z.string() }),
  z.object({ type: z.literal("song"), song: sharedSongSchema }),
  z.object({ type: z.literal("song_remove"), id: z.string() }),
  z.object({ type: z.literal("points"), points: pointsSchema }),
  z.object({ type: z.literal("sfx_stop") }),
  z.object({ type: z.literal("error"), code: z.enum(["BAD_MESSAGE", "FORBIDDEN"]) })
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;

export const wsTicketSchema = z.object({ ticket: z.string() });
