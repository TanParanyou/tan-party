import { z } from "zod";
import { wallModeSchema } from "./live.schema.js";
import { localizedTextSchema } from "./localized-text.js";

export const themePresetSchema = z.enum(["neon", "gala", "tropical", "minimal"]);
export type ThemePreset = z.infer<typeof themePresetSchema>;

/** NAME: guests pick themselves from the list. CODE: guests type their employee/ticket code. */
export const checkinModeSchema = z.enum(["NAME", "CODE"]);
export type CheckinMode = z.infer<typeof checkinModeSchema>;

export const staffRoleSchema = z.enum(["MC", "MODERATOR", "CHECKIN"]);
export type StaffRole = z.infer<typeof staffRoleSchema>;

/** Everyone who can act inside one event. ADMIN is the organizer who owns it. */
export const eventRoleSchema = z.enum(["ADMIN", "MC", "MODERATOR", "CHECKIN", "GUEST"]);
export type EventRole = z.infer<typeof eventRoleSchema>;

export const eventCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);

/** The calendar day at the venue, YYYY-MM-DD. No time zone: it is a day, not an instant. */
export const eventDateSchema = z.string().date().nullable();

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
  checkedInCount: z.number().int()
});
export type EventSummary = z.infer<typeof eventSummarySchema>;

export const eventDetailSchema = eventSummarySchema.extend({
  /** Roles that already have an active PIN. The PIN itself is only shown once, when issued. */
  staffRoles: z.array(staffRoleSchema)
});
export type EventDetail = z.infer<typeof eventDetailSchema>;

export const cloneEventSchema = z.object({ rehearsal: z.boolean() });

export const staffLoginSchema = z.object({ pin: z.string().regex(/^\d{6}$/) });
export const staffLoginResultSchema = z.object({ eventId: z.string(), role: staffRoleSchema });
export type StaffLoginResult = z.infer<typeof staffLoginResultSchema>;

export const issuedPinSchema = z.object({ role: staffRoleSchema, pin: z.string() });
export type IssuedPin = z.infer<typeof issuedPinSchema>;
