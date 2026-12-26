import { z } from "zod";
import { localizedTextSchema } from "./localized-text.js";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export const entryStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);
export type EntryStatus = z.infer<typeof entryStatusSchema>;

/** One costume. It competes in every category of the event. */
export const contestEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  photoId: z.string(),
  status: entryStatusSchema
});
export type ContestEntry = z.infer<typeof contestEntrySchema>;

export const entryNameSchema = z.string().trim().min(1).max(120);
export const reviewEntrySchema = z.object({ status: z.enum(["APPROVED", "REJECTED"]) });

export const updateEntrySchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]).optional(),
    name: entryNameSchema.optional()
  })
  .refine((v) => v.status !== undefined || v.name !== undefined, { message: "status or name required" });
export type UpdateEntryInput = z.infer<typeof updateEntrySchema>;

export const bulkEntriesSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(200),
  status: z.enum(["APPROVED", "REJECTED"])
});
export type BulkEntriesInput = z.infer<typeof bulkEntriesSchema>;

export const categoryStatusSchema = z.enum(["DRAFT", "OPEN", "CLOSED"]);
export type CategoryStatus = z.infer<typeof categoryStatusSchema>;

export const createCategorySchema = z.object({
  name: localizedTextSchema,
  /** Votes each guest may cast in this category. */
  quota: z.number().int().min(1).max(10),
  /** Scores stay hidden from every screen until the reveal. */
  blind: z.boolean()
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z.object({
  name: localizedTextSchema.optional(),
  quota: z.number().int().min(1).max(10).optional(),
  status: z.enum(["OPEN", "CLOSED"]).optional(),
  blind: z.boolean().optional(),
  showOnStage: z.boolean().optional()
});
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const voteCategorySchema = createCategorySchema.extend({
  id: z.string(),
  status: categoryStatusSchema,
  revealStep: z.number().int()
});
export type VoteCategory = z.infer<typeof voteCategorySchema>;

export const contestSchema = z.object({
  categories: z.array(voteCategorySchema),
  /** Approved entries only. */
  entries: z.array(contestEntrySchema)
});
export type Contest = z.infer<typeof contestSchema>;

export const myContestSchema = z.object({
  entry: contestEntrySchema.nullable(),
  votes: z.array(z.object({ categoryId: z.string(), entryId: z.string() }))
});
export type MyContest = z.infer<typeof myContestSchema>;

export const castVoteSchema = z.object({
  categoryId: z.string().uuid(),
  entryId: z.string().uuid(),
  selected: z.boolean()
});
export type CastVoteInput = z.infer<typeof castVoteSchema>;

export const tallySchema = z.object({
  voters: z.number().int(),
  /** Null for blind categories: the reveal is the only way scores come out. */
  scores: z.array(z.object({ entryId: z.string(), votes: z.number().int() })).nullable()
});
export type Tally = z.infer<typeof tallySchema>;

/** The step the MC expects next, so a double tap cannot skip a place. */
export const revealSchema = z.object({ step: z.number().int().min(1).max(3) });

export const podiumEntrySchema = z.object({
  rank: z.number().int(),
  name: z.string(),
  photoId: z.string(),
  votes: z.number().int()
});
export type PodiumEntry = z.infer<typeof podiumEntrySchema>;

/** What the room shows for a category. Holds only places already announced. */
export const stageVoteSchema = z.object({
  categoryId: z.string(),
  name: localizedTextSchema,
  status: categoryStatusSchema,
  blind: z.boolean(),
  podium: z.array(podiumEntrySchema),
  isFinal: z.boolean()
});
export type StageVote = z.infer<typeof stageVoteSchema>;
