import { z } from "zod";
import { eventRoleSchema, publicEventSchema } from "./event.schema.js";
import { localizedTextSchema } from "./localized-text.js";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

export const guestImportRowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: optionalText(40),
  department: optionalText(80),
  tableNo: optionalText(20)
});
export type GuestImportRow = z.infer<typeof guestImportRowSchema>;

export const createGuestSchema = guestImportRowSchema.extend({
  checkedIn: z.boolean().default(false)
});
export type CreateGuestInput = z.input<typeof createGuestSchema>;

export const updateGuestSchema = guestImportRowSchema;
export type UpdateGuestInput = z.infer<typeof updateGuestSchema>;

export const bulkGuestsSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("CHECKIN"), ids: z.array(z.string().uuid()).min(1).max(500) }),
  z.object({ action: z.literal("UNDO_CHECKIN"), ids: z.array(z.string().uuid()).min(1).max(500) }),
  z.object({ action: z.literal("DELETE"), ids: z.array(z.string().uuid()).min(1).max(500) })
]);
export type BulkGuestsInput = z.infer<typeof bulkGuestsSchema>;

export const bulkGuestsResultSchema = z.object({ affected: z.number().int(), skipped: z.number().int() });
export type BulkGuestsResult = z.infer<typeof bulkGuestsResultSchema>;

export const MAX_IMPORT_ROWS = 2000;
export const importGuestsSchema = z.object({
  rows: z.array(guestImportRowSchema).min(1).max(MAX_IMPORT_ROWS)
});

export const importResultSchema = z.object({ received: z.number(), total: z.number() });
export type ImportResult = z.infer<typeof importResultSchema>;

export const guestSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string().nullable(),
  department: z.string().nullable(),
  tableNo: z.string().nullable(),
  checkedInAt: z.string().nullable(),
  hasDevice: z.boolean()
});
export type Guest = z.infer<typeof guestSchema>;

/** What an anonymous visitor may see while looking for their own name. */
export const guestSearchResultSchema = z.object({
  id: z.string(),
  name: z.string(),
  department: z.string().nullable()
});
export type GuestSearchResult = z.infer<typeof guestSearchResultSchema>;

export const joinEventSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("NAME"), guestId: z.string().uuid() }),
  z.object({ mode: z.literal("CODE"), code: z.string().trim().min(1).max(40) }),
  z.object({ mode: z.literal("OPEN"), name: z.string().trim().min(1).max(120) })
]);
export type JoinEventInput = z.infer<typeof joinEventSchema>;

export const setCheckinSchema = z.object({ checkedIn: z.boolean() });

export const eventAccessSchema = z.object({
  event: publicEventSchema,
  role: eventRoleSchema,
  guest: guestSchema.nullable(),
  wins: z.array(
    z.object({
      id: z.string(),
      prizeName: localizedTextSchema,
      photoId: z.string().nullable(),
      claimedAt: z.string().nullable()
    })
  )
});
export type EventAccess = z.infer<typeof eventAccessSchema>;
