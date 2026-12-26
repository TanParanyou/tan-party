import { z } from "zod";
import { wonPrizeSchema } from "./draw.schema.js";

/* ---------- Sounds and branding ---------- */

export const AUDIO_TYPES = ["audio/mpeg", "audio/wav"] as const;
export type AudioType = (typeof AUDIO_TYPES)[number];
export const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

export const soundKindSchema = z.enum(["SFX", "BGM"]);
export type SoundKind = z.infer<typeof soundKindSchema>;
export const soundNameSchema = z.string().trim().min(1).max(60);
export const soundSchema = z.object({ id: z.string(), name: z.string(), kind: soundKindSchema });
export type Sound = z.infer<typeof soundSchema>;

export const updateSoundSchema = z
  .object({
    name: soundNameSchema.optional(),
    kind: soundKindSchema.optional()
  })
  .refine((v) => v.name !== undefined || v.kind !== undefined, { message: "name or kind required" });
export type UpdateSoundInput = z.infer<typeof updateSoundSchema>;

/* ---------- Stage backdrops ---------- */

export const BACKDROP_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const BACKDROP_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export type BackdropMediaType =
  | (typeof BACKDROP_IMAGE_TYPES)[number]
  | (typeof BACKDROP_VIDEO_TYPES)[number];
export const MAX_BACKDROP_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_BACKDROP_VIDEO_BYTES = 25 * 1024 * 1024;

export const backdropKindSchema = z.enum(["IMAGE", "VIDEO", "YOUTUBE"]);
export type BackdropKind = z.infer<typeof backdropKindSchema>;

export const backdropPresetSchema = z.enum(["none", "aurora", "spotlight", "particles", "grid"]);
export type BackdropPreset = z.infer<typeof backdropPresetSchema>;

export const backdropNameSchema = z.string().trim().min(1).max(80);

export const backdropSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: backdropKindSchema,
  mime: z.string().nullable(),
  videoId: z.string().nullable()
});
export type BackdropItem = z.infer<typeof backdropSchema>;

export const createYoutubeBackdropSchema = z.object({
  name: backdropNameSchema,
  url: z.string().trim().min(1).max(300)
});
export type CreateYoutubeBackdropInput = z.infer<typeof createYoutubeBackdropSchema>;

export const updateBackdropSchema = z.object({
  name: backdropNameSchema
});
export type UpdateBackdropInput = z.infer<typeof updateBackdropSchema>;

/* ---------- Karaoke ---------- */

export const songStatusSchema = z.enum(["PENDING", "QUEUED", "PLAYING", "DONE", "REJECTED"]);
export type SongStatus = z.infer<typeof songStatusSchema>;

export const requestSongSchema = z.object({
  /** A YouTube link or video id. */
  url: z.string().trim().min(1).max(300),
  singer: z.string().trim().max(120).default(""),
  duet: z.boolean().default(false)
});
export type RequestSongInput = z.input<typeof requestSongSchema>;

export const updateSongSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "PLAY", "DONE", "TOP"])
});
export type SongAction = z.infer<typeof updateSongSchema>["action"];

export const bulkSongsSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(200),
  action: z.enum(["APPROVE", "REJECT"])
});
export type BulkSongsInput = z.infer<typeof bulkSongsSchema>;

export const songSchema = z.object({
  id: z.string(),
  videoId: z.string(),
  title: z.string(),
  singer: z.string(),
  duet: z.boolean(),
  status: songStatusSchema,
  votes: z.number().int(),
  voted: z.boolean(),
  mine: z.boolean(),
  /** What the MC pushed up, as a time; 0 when untouched. */
  bump: z.number(),
  createdAt: z.number()
});
export type Song = z.infer<typeof songSchema>;
/** The part of a song that is the same for everyone. */
export const sharedSongSchema = songSchema.omit({ voted: true, mine: true });
export type SharedSong = z.infer<typeof sharedSongSchema>;

/** The order of the queue: what the MC pushed up, then upvotes, then first come. */
export const compareSongs = (a: SharedSong, b: SharedSong): number =>
  b.bump - a.bump || b.votes - a.votes || a.createdAt - b.createdAt;

export const videoSchema = z.object({ videoId: z.string(), title: z.string() });
export type Video = z.infer<typeof videoSchema>;
/** available is false when there is no API key or the daily quota is spent: paste a link instead. */
export const songSearchSchema = z.object({ available: z.boolean(), results: z.array(videoSchema) });
export type SongSearch = z.infer<typeof songSearchSchema>;

export const stageKaraokeSchema = z.object({
  now: z
    .object({
      songId: z.string(),
      videoId: z.string(),
      title: z.string(),
      singer: z.string(),
      duet: z.boolean()
    })
    .nullable(),
  next: z.array(z.object({ songId: z.string(), title: z.string(), singer: z.string() }))
});
export type StageKaraoke = z.infer<typeof stageKaraokeSchema>;

/** Accepts the usual YouTube link shapes, or a bare 11-character id. */
export function parseVideoId(input: string): string | null {
  const text = input.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  const match =
    /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/.exec(
      text
    );
  return match?.[1] ?? null;
}

/* ---------- Reactions and wall ---------- */

export const REACTIONS = ["👏", "❤️", "😂", "🎉", "🔥", "😍"] as const;
export const reactionSchema = z.enum(REACTIONS);
export type Reaction = z.infer<typeof reactionSchema>;

export const wallModeSchema = z.enum(["PRE_APPROVE", "INSTANT"]);
export type WallMode = z.infer<typeof wallModeSchema>;
export const wallStatusSchema = z.enum(["PENDING", "APPROVED", "HIDDEN"]);
export type WallStatus = z.infer<typeof wallStatusSchema>;

export const wallTextSchema = z.string().trim().max(200);
export const createWallPostSchema = z.object({ text: wallTextSchema.min(1) });
export const reviewWallSchema = z.object({ status: z.enum(["APPROVED", "HIDDEN"]) });
export const wallPanicSchema = z.object({ hidden: z.boolean() });

export const bulkWallSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(200),
  status: z.enum(["APPROVED", "HIDDEN"])
});
export type BulkWallInput = z.infer<typeof bulkWallSchema>;

export const wallPostSchema = z.object({
  id: z.string(),
  name: z.string(),
  text: z.string(),
  photoId: z.string().nullable(),
  status: wallStatusSchema
});
export type WallPost = z.infer<typeof wallPostSchema>;

/* ---------- Mini games ---------- */

export const raceModeSchema = z.enum(["SOLO", "TABLE", "DEPARTMENT"]);
export type RaceMode = z.infer<typeof raceModeSchema>;
export const MAX_SHAKES_PER_BATCH = 10;
export const SHAKE_BATCH_MS = 250;
/** Everyone sees 3, 2, 1 before a race counts or a quiz question opens. */
export const GET_READY_MS = 3000;

const optionsSchema = z.array(z.string().trim().min(1).max(80)).min(2).max(4);

export const createQuizQuestionSchema = z
  .object({
    question: z.string().trim().min(1).max(200),
    options: optionsSchema,
    correct: z.number().int().min(0).max(3),
    seconds: z.number().int().min(5).max(60)
  })
  .refine((q) => q.correct < q.options.length, { path: ["correct"], message: "not an option" });
export type CreateQuizQuestionInput = z.infer<typeof createQuizQuestionSchema>;

export const importQuizQuestionsSchema = z.object({
  questions: z.array(createQuizQuestionSchema).min(1).max(100)
});
export type ImportQuizQuestionsInput = z.infer<typeof importQuizQuestionsSchema>;
export const quizQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  correct: z.number().int(),
  seconds: z.number().int()
});
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

export const gameCommandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start_race"),
    mode: raceModeSchema,
    seconds: z.number().int().min(5).max(60)
  }),
  z.object({ action: z.literal("start_quiz"), questionId: z.string().uuid() }),
  z.object({ action: z.literal("start_bingo") }),
  z.object({
    action: z.literal("start_poll"),
    question: z.string().trim().min(1).max(200),
    options: optionsSchema
  }),
  /** Quiz: show the answer. Poll: stop taking votes. Race: stop early. */
  z.object({ action: z.literal("close") }),
  /** Quiz: show the leaderboard. */
  z.object({ action: z.literal("board") }),
  /** Bingo: draw the next number. */
  z.object({ action: z.literal("draw_number") }),
  /** Takes the game off every screen. */
  z.object({ action: z.literal("end") }),
  /** Forgets quiz totals before a new round. */
  z.object({ action: z.literal("reset_scores") })
]);
export type GameCommand = z.infer<typeof gameCommandSchema>;

const leadersSchema = z.array(z.object({ name: z.string(), score: z.number().int() }));
export type Leader = z.infer<typeof leadersSchema>[number];

export const gameViewSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("race"),
    id: z.string(),
    mode: raceModeSchema,
    phase: z.enum(["open", "ended"]),
    startsAt: z.number().default(0),
    endsAt: z.number(),
    players: z.number().int(),
    leaders: leadersSchema
  }),
  z.object({
    kind: z.literal("quiz"),
    id: z.string(),
    question: z.string(),
    options: z.array(z.string()),
    phase: z.enum(["open", "reveal", "board"]),
    startsAt: z.number().default(0),
    endsAt: z.number(),
    answered: z.number().int(),
    /** Both null until the reveal. */
    correct: z.number().int().nullable(),
    counts: z.array(z.number().int()).nullable(),
    leaders: leadersSchema
  }),
  z.object({
    kind: z.literal("bingo"),
    id: z.string(),
    phase: z.literal("open"),
    drawn: z.array(z.number().int()),
    winners: z.array(z.string())
  }),
  z.object({
    kind: z.literal("poll"),
    id: z.string(),
    question: z.string(),
    options: z.array(z.string()),
    phase: z.enum(["open", "closed"]),
    counts: z.array(z.number().int())
  })
]);
export type GameView = z.infer<typeof gameViewSchema>;

export const gameResultSchema = z.object({ id: z.string(), result: gameViewSchema, createdAt: z.string() });
export type GameResult = z.infer<typeof gameResultSchema>;

/* ---------- Party points: one score across games, votes and the wall ---------- */

export const scoreboardSchema = z.object({
  people: leadersSchema,
  /** Average per scoring member, so a big table has no head start. */
  teams: leadersSchema
});
export type Scoreboard = z.infer<typeof scoreboardSchema>;
export const pointsSchema = z.object({ score: z.number().int(), rank: z.number().int().nullable() });
export type Points = z.infer<typeof pointsSchema>;
export const personScoreSchema = z.object({
  name: z.string(),
  table: z.string().nullable(),
  department: z.string().nullable(),
  score: z.number().int()
});
export type PersonScore = z.infer<typeof personScoreSchema>;

/* ---------- Run of show ---------- */

export const cueActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("scene"), scene: z.enum(["welcome", "karaoke", "wall", "scores"]) }),
  z.object({ type: z.literal("prize"), prizeId: z.string().uuid() }),
  z.object({ type: z.literal("vote"), categoryId: z.string().uuid() }),
  z.object({
    type: z.literal("game"),
    command: gameCommandSchema.refine((command) => command.action.startsWith("start_"), "must start a game")
  })
]);
export type CueAction = z.infer<typeof cueActionSchema>;
export const newCueSchema = z.object({ title: z.string().trim().min(1).max(200), action: cueActionSchema });
export type NewCue = z.infer<typeof newCueSchema>;
export const updateCueSchema = newCueSchema
  .partial()
  .refine((v) => v.title !== undefined || v.action !== undefined, { message: "title or action required" });
export type UpdateCueInput = z.infer<typeof updateCueSchema>;
export const cueSchema = newCueSchema.extend({ id: z.string() });
export type Cue = z.infer<typeof cueSchema>;
export const MAX_CUES = 100;
export const addCuesSchema = z.object({ cues: z.array(newCueSchema).min(1).max(MAX_CUES) });
export const orderCuesSchema = z.object({ ids: z.array(z.string().uuid()).max(MAX_CUES) });

/* ---------- After the party ---------- */

export const eventSummaryReportSchema = z.object({
  guests: z.object({ total: z.number().int(), checkedIn: z.number().int() }),
  winners: z.array(wonPrizeSchema),
  scores: z.array(personScoreSchema),
  games: z.array(gameResultSchema),
  photos: z.array(z.object({ photoId: z.string(), name: z.string() }))
});
export type EventSummaryReport = z.infer<typeof eventSummaryReportSchema>;

/** What only this phone needs to know about the running game. */
export const playerViewSchema = z.object({
  gameId: z.string(),
  choice: z.number().int().nullable(),
  score: z.number().int(),
  correct: z.boolean().nullable(),
  bingo: z.boolean()
});
export type PlayerView = z.infer<typeof playerViewSchema>;

/**
 * A 5x5 card in row order, 0 marking the free centre. Derived from the game and guest ids, so the
 * phone and the server build the same card without storing it.
 */
export function bingoCard(seed: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  const next = () => {
    hash = (hash + 0x6d2b79f5) | 0;
    let t = Math.imul(hash ^ (hash >>> 15), 1 | hash);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Each column draws from its own block of 15, as on a paper card
  const columns = [0, 1, 2, 3, 4].map((column) => {
    const pool = Array.from({ length: 15 }, (_, i) => column * 15 + i + 1);
    return Array.from({ length: 5 }, () => pool.splice(Math.floor(next() * pool.length), 1)[0] ?? 0);
  });
  return Array.from({ length: 25 }, (_, i) => (i === 12 ? 0 : (columns[i % 5]?.[Math.floor(i / 5)] ?? 0)));
}

export function hasBingo(card: number[], drawn: number[]): boolean {
  const marked = card.map((n) => n === 0 || drawn.includes(n));
  const line = (start: number, step: number) => [0, 1, 2, 3, 4].every((i) => marked[start + i * step]);
  return [0, 1, 2, 3, 4].some((i) => line(i * 5, 1) || line(i, 5)) || line(0, 6) || line(4, 4);
}
