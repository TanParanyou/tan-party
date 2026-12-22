import { z } from "zod";
import { stageVoteSchema } from "./contest.schema.js";
import { drawAnimationSchema, drawResultSchema } from "./draw.schema.js";
import { localizedTextSchema } from "./localized-text.js";

/** Grows with each module; only scenes the Big Screen can actually render belong here. */
export const sceneSchema = z.enum(["welcome", "draw", "vote"]);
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

export const roomStateSchema = z.object({
  scene: sceneSchema,
  /** Prize shown on stage before the draw starts. */
  prize: z
    .object({ id: z.string(), name: localizedTextSchema, animation: drawAnimationSchema })
    .nullable(),
  draw: drawResultSchema.nullable(),
  vote: stageVoteSchema.nullable()
});
export type RoomState = z.infer<typeof roomStateSchema>;

export const roomStatsSchema = z.object({
  online: z.number().int(),
  checkedIn: z.number().int(),
  total: z.number().int()
});
export type RoomStats = z.infer<typeof roomStatsSchema>;

export const socketRoleSchema = z.enum(["CONTROL", "STAGE", "STAFF", "GUEST"]);
/** CONTROL: MC or organizer. STAGE: projector, receive-only. STAFF: other helpers. */
export type SocketRole = z.infer<typeof socketRoleSchema>;

/** Kept as raw strings so the Durable Object answers them without waking from hibernation. */
export const WS_PING = "ping";
export const WS_PONG = "pong";

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("scene_change"), scene: sceneSchema }),
  z.object({
    type: z.literal("prize_select"),
    prize: z.object({
      id: z.string().uuid(),
      name: localizedTextSchema,
      animation: drawAnimationSchema
    })
  }),
  z.object({
    type: z.literal("soundboard_trigger"),
    sfxId: sfxIdSchema,
    volume: z.number().min(0).max(1)
  }),
  z.object({ type: z.literal("soundboard_stop") })
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("state"), state: roomStateSchema }),
  z.object({ type: z.literal("draw"), state: roomStateSchema }),
  z.object({ type: z.literal("stats"), stats: roomStatsSchema }),
  z.object({ type: z.literal("sfx"), sfxId: sfxIdSchema, volume: z.number() }),
  z.object({ type: z.literal("sfx_stop") }),
  z.object({ type: z.literal("error"), code: z.enum(["BAD_MESSAGE", "FORBIDDEN"]) })
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;

export const wsTicketSchema = z.object({ ticket: z.string() });
