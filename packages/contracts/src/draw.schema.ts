import { z } from "zod";
import { localizedTextSchema } from "./localized-text.js";

export const prizePoolSchema = z.enum(["CHECKED_IN", "ALL", "DEPARTMENT"]);
export type PrizePool = z.infer<typeof prizePoolSchema>;

export const drawAnimationSchema = z.enum(["SLOT", "WHEEL", "CARD"]);
export type DrawAnimation = z.infer<typeof drawAnimationSchema>;

/** How long the stage spins before the names appear. Every screen waits the same time. */
export const DRAW_ANIMATION_MS = 4000;
export const MAX_BATCH_DRAW = 10;
/** In a batch, names stop one after another so each winner gets a moment. */
export const REVEAL_STEP_MS = 900;
export const drawDurationMs = (winners: number): number =>
  DRAW_ANIMATION_MS + Math.max(0, winners - 1) * REVEAL_STEP_MS;

export const createPrizeSchema = z
  .object({
    name: localizedTextSchema,
    quantity: z.number().int().min(1).max(500),
    pool: prizePoolSchema.default("CHECKED_IN"),
    department: z
      .string()
      .trim()
      .max(80)
      .nullish()
      .transform((value) => value || null)
  })
  .refine((prize) => prize.pool !== "DEPARTMENT" || prize.department !== null, {
    path: ["department"],
    message: "department is required for this pool"
  });
export type CreatePrizeInput = z.input<typeof createPrizeSchema>;

export const updatePrizeSchema = createPrizeSchema;
export type UpdatePrizeInput = z.input<typeof updatePrizeSchema>;

export const prizeSchema = z.object({
  id: z.string(),
  name: localizedTextSchema,
  quantity: z.number().int(),
  remaining: z.number().int(),
  eligibleCount: z.number().int().default(0),
  pool: prizePoolSchema,
  department: z.string().nullable(),
  photoId: z.string().nullable()
});
export type Prize = z.infer<typeof prizeSchema>;

export const winnerSchema = z.object({
  id: z.string(),
  guestId: z.string(),
  name: z.string(),
  department: z.string().nullable(),
  tableNo: z.string().nullable()
});
export type Winner = z.infer<typeof winnerSchema>;

export const runDrawSchema = z.object({
  prizeId: z.string().uuid(),
  count: z.number().int().min(1).max(MAX_BATCH_DRAW),
  animation: drawAnimationSchema
});
export type RunDrawInput = z.infer<typeof runDrawSchema>;

export const forfeitReasonSchema = z.enum(["NO_SHOW", "DECLINED"]);
export type ForfeitReason = z.infer<typeof forfeitReasonSchema>;
export const redrawSchema = z.object({
  reason: forfeitReasonSchema,
  animation: drawAnimationSchema
});
export type RedrawInput = z.infer<typeof redrawSchema>;

export const drawResultSchema = z.object({
  id: z.string(),
  prizeId: z.string(),
  prizeName: localizedTextSchema,
  animation: drawAnimationSchema,
  photoId: z.string().nullable().default(null),
  winners: z.array(winnerSchema)
});
export type DrawResult = z.infer<typeof drawResultSchema>;

export const auditEntrySchema = z.object({
  id: z.string(),
  action: z.enum([
    "DRAW",
    "FORFEIT",
    "PIN_ISSUED",
    "PIN_REVOKED",
    "MEMBER_ADDED",
    "MEMBER_REMOVED",
    "MEMBER_ROLE_CHANGED",
    "DEVICE_RESET",
    "WALL_DELETE",
    "CLAIM",
    "UNCLAIM",
    "GUEST_UPDATED",
    "GUEST_DELETED",
    "GUESTS_BULK_DELETED",
    "EVENT_SETTINGS_UPDATED"
  ]),
  actor: z.string(),
  detail: z.object({
    prizeName: localizedTextSchema.optional(),
    names: z.array(z.string()).optional(),
    reason: forfeitReasonSchema.optional(),
    role: z.string().optional(),
    email: z.string().optional(),
    count: z.number().int().optional()
  }),
  createdAt: z.string()
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const wonPrizeSchema = winnerSchema.extend({
  prizeId: z.string(),
  prizeName: localizedTextSchema,
  status: z.enum(["WON", "FORFEITED"]),
  drawnAt: z.string(),
  /** When the prize was handed over; null while it waits for its owner. */
  claimedAt: z.string().nullable()
});
export type WonPrize = z.infer<typeof wonPrizeSchema>;
export const setClaimedSchema = z.object({ claimed: z.boolean() });

export const drawHistorySchema = z.object({
  winners: z.array(wonPrizeSchema),
  audit: z.array(auditEntrySchema)
});
export type DrawHistory = z.infer<typeof drawHistorySchema>;
