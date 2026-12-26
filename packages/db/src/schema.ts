import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type {
  AuditEntry,
  BackdropKind,
  CategoryStatus,
  CheckinMode,
  CueAction,
  EntryStatus,
  GameView,
  Video,
  LocalizedText,
  MemberRole,
  PrizePool,
  StaffRole,
  ThemePreset,
  SongStatus,
  SoundKind,
  WallMode,
  WallStatus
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
    wallMode: text("wall_mode").$type<WallMode>().notNull().default("PRE_APPROVE"),
    blockedWords: text("blocked_words", { mode: "json" }).$type<string[]>().notNull().default([]),
    logoId: text("logo_id"),
    eventDate: text("event_date"),
    isRehearsal: integer("is_rehearsal", { mode: "boolean" }).notNull().default(false),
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

/** Account-based invited event team members (co-organizers or persistent crew accounts). */
export const eventMembers = sqliteTable(
  "event_members",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<MemberRole>().notNull(),
    addedBy: text("added_by").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [
    uniqueIndex("event_members_event_user_uq").on(table.eventId, table.userId),
    index("event_members_user_idx").on(table.userId)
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
    photoId: text("photo_id"),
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
    drawnAt: integer("drawn_at", { mode: "timestamp_ms" }).notNull(),
    claimedAt: integer("claimed_at", { mode: "timestamp_ms" })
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

/* ---------- Sounds, karaoke, wall, games ---------- */

export const sounds = sqliteTable(
  "sounds",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<SoundKind>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("sounds_event_idx").on(table.eventId)]
);

export const backdrops = sqliteTable(
  "backdrops",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<BackdropKind>().notNull(),
    mime: text("mime"),
    videoId: text("video_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("backdrops_event_idx").on(table.eventId)]
);

export const songs = sqliteTable(
  "songs",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    guestId: text("guest_id").references(() => guests.id),
    videoId: text("video_id").notNull(),
    title: text("title").notNull(),
    singer: text("singer").notNull(),
    duet: integer("duet", { mode: "boolean" }).notNull(),
    status: text("status").$type<SongStatus>().notNull(),
    /** Set when the MC pushes a song to the front. */
    bump: integer("bump").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("songs_event_status_idx").on(table.eventId, table.status)]
);

export const songVotes = sqliteTable(
  "song_votes",
  {
    songId: text("song_id")
      .notNull()
      .references(() => songs.id, { onDelete: "cascade" }),
    guestId: text("guest_id")
      .notNull()
      .references(() => guests.id)
  },
  (table) => [primaryKey({ columns: [table.songId, table.guestId] })]
);

/** Search results are the same for every event, so they are cached once to save YouTube quota. */
export const youtubeCache = sqliteTable("youtube_cache", {
  query: text("query").primaryKey(),
  results: text("results", { mode: "json" }).$type<Video[]>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
});

export const wallPosts = sqliteTable(
  "wall_posts",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    guestId: text("guest_id")
      .notNull()
      .references(() => guests.id),
    name: text("name").notNull(),
    text: text("text").notNull(),
    photoId: text("photo_id").unique(),
    status: text("status").$type<WallStatus>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("wall_posts_event_created_idx").on(table.eventId, table.createdAt)]
);

export const quizQuestions = sqliteTable(
  "quiz_questions",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    options: text("options", { mode: "json" }).$type<string[]>().notNull(),
    correct: integer("correct").notNull(),
    seconds: integer("seconds").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("quiz_questions_event_idx").on(table.eventId)]
);

/** The run of show: what the MC starts, in order. */
export const cues = sqliteTable(
  "cues",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    action: text("action", { mode: "json" }).$type<CueAction>().notNull()
  },
  (table) => [index("cues_event_idx").on(table.eventId, table.position)]
);

/** Final standings of a finished game. Live play stays in the room. */
export const gameResults = sqliteTable(
  "game_results",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    result: text("result", { mode: "json" }).$type<GameView>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("game_results_event_idx").on(table.eventId)]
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
