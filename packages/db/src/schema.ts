import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type {
  AuditEntry,
  CategoryStatus,
  CheckinMode,
  EntryStatus,
  LocalizedText,
  PrizePool,
  StaffRole,
  ThemePreset
} from "@tan-party/contracts";

/* ---------- Better Auth ---------- */

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)]
);

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)]
);

export const verifications = sqliteTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

/* ---------- Events ---------- */

export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text("code").notNull().unique(),
    name: text("name", { mode: "json" }).$type<LocalizedText>().notNull(),
    theme: text("theme").$type<ThemePreset>().notNull(),
    checkinMode: text("checkin_mode").$type<CheckinMode>().notNull(),
    openJoin: integer("open_join", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("events_owner_idx").on(table.ownerId)]
);

/** One active PIN per role. Issuing a new PIN replaces the row id, which revokes old staff tokens. */
export const staffAccess = sqliteTable(
  "staff_access",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    role: text("role").$type<StaffRole>().notNull(),
    pinHash: text("pin_hash").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [
    uniqueIndex("staff_access_event_role_uq").on(table.eventId, table.role),
    uniqueIndex("staff_access_event_pin_uq").on(table.eventId, table.pinHash)
  ]
);

export const guests = sqliteTable(
  "guests",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code"),
    department: text("department"),
    tableNo: text("table_no"),
    /** The one browser that claimed this guest. Null until they join. */
    deviceId: text("device_id"),
    checkedInAt: integer("checked_in_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [
    uniqueIndex("guests_event_code_uq").on(table.eventId, table.code),
    index("guests_event_name_idx").on(table.eventId, table.name)
  ]
);

/* ---------- Lucky draw ---------- */

export const prizes = sqliteTable(
  "prizes",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name", { mode: "json" }).$type<LocalizedText>().notNull(),
    quantity: integer("quantity").notNull(),
    pool: text("pool").$type<PrizePool>().notNull(),
    department: text("department"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("prizes_event_idx").on(table.eventId)]
);

export const drawWinners = sqliteTable(
  "draw_winners",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    prizeId: text("prize_id")
      .notNull()
      .references(() => prizes.id),
    guestId: text("guest_id")
      .notNull()
      .references(() => guests.id),
    /** 1..quantity. Two MCs drawing at once cannot take the same unit of a prize. */
    slot: integer("slot").notNull(),
    status: text("status").$type<"WON" | "FORFEITED">().notNull(),
    drawnAt: integer("drawn_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [
    // A guest is drawn at most once per event, even after forfeiting
    uniqueIndex("draw_winners_event_guest_uq").on(table.eventId, table.guestId),
    uniqueIndex("draw_winners_prize_slot_uq")
      .on(table.prizeId, table.slot)
      .where(sql`status = 'WON'`)
  ]
);

/* ---------- Costume vote ---------- */

export const contestEntries = sqliteTable(
  "contest_entries",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Null when the team uploaded the photo. */
    guestId: text("guest_id").references(() => guests.id),
    name: text("name").notNull(),
    /** Changes with every upload, so a photo URL can be cached forever. */
    photoId: text("photo_id").notNull().unique(),
    status: text("status").$type<EntryStatus>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [uniqueIndex("contest_entries_event_guest_uq").on(table.eventId, table.guestId)]
);

export const voteCategories = sqliteTable(
  "vote_categories",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name", { mode: "json" }).$type<LocalizedText>().notNull(),
    quota: integer("quota").notNull(),
    blind: integer("blind", { mode: "boolean" }).notNull(),
    status: text("status").$type<CategoryStatus>().notNull(),
    revealStep: integer("reveal_step").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("vote_categories_event_idx").on(table.eventId)]
);

export const votes = sqliteTable(
  "votes",
  {
    categoryId: text("category_id")
      .notNull()
      .references(() => voteCategories.id, { onDelete: "cascade" }),
    guestId: text("guest_id")
      .notNull()
      .references(() => guests.id),
    entryId: text("entry_id")
      .notNull()
      .references(() => contestEntries.id)
  },
  (table) => [primaryKey({ columns: [table.categoryId, table.guestId, table.entryId] })]
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    action: text("action").$type<AuditEntry["action"]>().notNull(),
    actor: text("actor").notNull(),
    detail: text("detail", { mode: "json" }).$type<AuditEntry["detail"]>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("audit_logs_event_created_idx").on(table.eventId, table.createdAt)]
);
