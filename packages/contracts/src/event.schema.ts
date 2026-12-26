import { z } from "zod";
import { wallModeSchema } from "./live.schema.js";
import { localizedTextSchema } from "./localized-text.js";
import { eventRoleSchema, staffRoleSchema } from "./rbac.js";

export {
  staffRoleSchema,
  memberRoleSchema,
  eventRoleSchema,
  type StaffRole,
  type MemberRole,
  type EventRole
} from "./rbac.js";

export const themePresetSchema = z.enum(["neon", "gala", "tropical", "minimal"]);
export type ThemePreset = z.infer<typeof themePresetSchema>;

/** NAME: guests pick themselves from the list. CODE: guests type their employee/ticket code. */
export const checkinModeSchema = z.enum(["NAME", "CODE"]);
export type CheckinMode = z.infer<typeof checkinModeSchema>;

export const eventCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);

/** The calendar day at the venue, YYYY-MM-DD. No time zone: it is a day, not an instant. */
export const eventDateSchema = z.string().date().nullable();

export const blockedWordsSchema = z.array(z.string().trim().min(1).max(40)).max(200);
export type BlockedWords = z.infer<typeof blockedWordsSchema>;

export const createEventSchema = z.object({
  name: localizedTextSchema,
  theme: themePresetSchema.default("neon"),
  checkinMode: checkinModeSchema.default("NAME"),
  openJoin: z.boolean().default(false),
  eventDate: eventDateSchema.default(null)
});
export type CreateEventInput = z.input<typeof createEventSchema>;

export const updateEventSchema = z
  .object({
    name: localizedTextSchema,
    theme: themePresetSchema,
    checkinMode: checkinModeSchema,
    openJoin: z.boolean(),
    wallMode: wallModeSchema,
    blockedWords: blockedWordsSchema,
    eventDate: eventDateSchema
  })
  .partial();
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const publicEventSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: localizedTextSchema,
  theme: themePresetSchema,
  checkinMode: checkinModeSchema,
  openJoin: z.boolean(),
  wallMode: wallModeSchema,
  logoId: z.string().nullable(),
  eventDate: eventDateSchema,
  /** A throwaway copy with simulated guests. The only kind of event that can be deleted. */
  isRehearsal: z.boolean()
});
export type PublicEvent = z.infer<typeof publicEventSchema>;

export const eventSummarySchema = publicEventSchema.extend({
  createdAt: z.string(),
  guestCount: z.number().int(),
  checkedInCount: z.number().int(),
  myRole: eventRoleSchema.default("OWNER")
});
export type EventSummary = z.infer<typeof eventSummarySchema>;

export const eventDetailSchema = eventSummarySchema.extend({
  /** Roles that already have an active PIN. The PIN itself is only shown once, when issued. */
  staffRoles: z.array(staffRoleSchema),
  blockedWords: blockedWordsSchema.default([])
});
export type EventDetail = z.infer<typeof eventDetailSchema>;

export const cloneEventSchema = z.object({ rehearsal: z.boolean() });

export const staffLoginSchema = z.object({ pin: z.string().regex(/^\d{6}$/) });
export const staffLoginResultSchema = z.object({ eventId: z.string(), role: staffRoleSchema });
export type StaffLoginResult = z.infer<typeof staffLoginResultSchema>;

export const issuedPinSchema = z.object({ role: staffRoleSchema, pin: z.string() });
export type IssuedPin = z.infer<typeof issuedPinSchema>;
