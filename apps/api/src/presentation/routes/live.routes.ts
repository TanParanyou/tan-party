import { Hono, type Context } from "hono";
import {
  addCuesSchema,
  backdropNameSchema,
  bulkSongsSchema,
  bulkWallSchema,
  createQuizQuestionSchema,
  createWallPostSchema,
  createYoutubeBackdropSchema,
  gameCommandSchema,
  importQuizQuestionsSchema,
  MAX_AUDIO_BYTES,
  MAX_BACKDROP_IMAGE_BYTES,
  MAX_BACKDROP_VIDEO_BYTES,
  MAX_CUES,
  orderCuesSchema,
  parseVideoId,
  requestSongSchema,
  reviewWallSchema,
  soundKindSchema,
  soundNameSchema,
  updateBackdropSchema,
  updateCueSchema,
  updateSongSchema,
  updateSoundSchema,
  wallPanicSchema,
  wallTextSchema,
  type SongSearch
} from "@tan-party/contracts";
import {
  ForbiddenError,
  NotFoundError,
  TooManyAttemptsError,
  ValidationError
} from "../../domain/errors/domain-error.js";
import { maskProfanity } from "../../domain/profanity.js";
import { detectAudioType } from "../../application/utils/audio-type.js";
import { detectBackdropType } from "../../application/utils/backdrop-type.js";
import { POINTS } from "../../application/game-rules.js";
import { toPlayer, type GuestRecord } from "../../application/ports/repositories.js";
import type { HonoAppEnv } from "../env.js";
import { readBody, readImage, readUpload, sendFile } from "../http.js";
import { requirePermission } from "../middleware/access.middleware.js";

const everyone = requirePermission("show:read");
const crew = requirePermission("sounds:read");
const reviewer = requirePermission("wall:moderate", "songs:moderate");
const control = requirePermission("show:manage", "sounds:manage", "games:manage");
const guestOnly = requirePermission("guest:participate");

const SEARCH_CACHE_MS = 24 * 60 * 60_000;
const SEARCHES_PER_PERSON = 15;
const SONGS_PER_GUEST = 10;
const POSTS_PER_GUEST = 30;

export const liveRoutes = new Hono<HonoAppEnv>()
  /* ---------- Uploaded sounds ---------- */
  .get("/sounds", crew, async (c) => c.json(await c.get("container").live.listSounds(c.get("event").id)))
  .post("/sounds", control, async (c) => {
    const name = soundNameSchema.parse(c.req.query("name"));
    const kind = soundKindSchema.parse(c.req.query("kind"));
    const bytes = await readUpload(c, MAX_AUDIO_BYTES);
    const type = detectAudioType(bytes);
    if (!type || bytes.byteLength > MAX_AUDIO_BYTES) {
      throw new ValidationError(
        "ใช้ไฟล์ MP3 หรือ WAV ขนาดไม่เกิน 5 MB",
        "Use an MP3 or WAV file up to 5 MB",
        "INVALID_AUDIO"
      );
    }
    const { live, soundFiles, room } = c.get("container");
    const eventId = c.get("event").id;
    const id = crypto.randomUUID();
    await soundFiles.put(eventId, id, bytes, type);
    await live.createSound(eventId, { id, name, kind });
    await room.notify(eventId, "sounds");
    return c.json({ id }, 201);
  })
  .get("/sounds/:soundId/file", crew, async (c) =>
    sendFile(c, await c.get("container").soundFiles.get(c.get("event").id, c.req.param("soundId")))
  )
  .patch("/sounds/:soundId", control, async (c) => {
    const input = await readBody(c, updateSoundSchema);
    const { live, room } = c.get("container");
    const eventId = c.get("event").id;
    const patch = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.kind !== undefined ? { kind: input.kind } : {})
    };
    if (!(await live.updateSound(eventId, c.req.param("soundId"), patch))) throw notFound();
    await room.notify(eventId, "sounds");
    return c.json({ ok: true });
  })
  .delete("/sounds/:soundId", control, async (c) => {
    const { live, soundFiles, room } = c.get("container");
    const eventId = c.get("event").id;
    if (!(await live.deleteSound(eventId, c.req.param("soundId")))) throw notFound();
    await soundFiles.remove(eventId, c.req.param("soundId"));
    await room.notify(eventId, "sounds");
    return c.json({ ok: true });
  })

  /* ---------- Stage backdrops ---------- */
  .get("/backdrops", crew, async (c) => c.json(await c.get("container").live.listBackdrops(c.get("event").id)))
  .post("/backdrops", control, async (c) => {
    const name = backdropNameSchema.parse(c.req.query("name"));
    const bytes = await readUpload(c, MAX_BACKDROP_VIDEO_BYTES);
    const detected = detectBackdropType(bytes);
    if (!detected) {
      throw new ValidationError(
        "ใช้รูป JPG, PNG, WebP (ไม่เกิน 5 MB) หรือวิดีโอ MP4, WebM (ไม่เกิน 25 MB)",
        "Use JPG, PNG, WebP (up to 5 MB) or MP4, WebM (up to 25 MB)",
        "INVALID_BACKDROP"
      );
    }
    const maxBytes = detected.kind === "IMAGE" ? MAX_BACKDROP_IMAGE_BYTES : MAX_BACKDROP_VIDEO_BYTES;
    if (bytes.byteLength > maxBytes) {
      throw new ValidationError(
        detected.kind === "IMAGE" ? "รูปพื้นหลังใหญ่เกิน 5 MB" : "วิดีโอพื้นหลังใหญ่เกิน 25 MB",
        detected.kind === "IMAGE" ? "Backdrop image exceeds 5 MB" : "Backdrop video exceeds 25 MB",
        "FILE_TOO_LARGE"
      );
    }
    const { live, backdropFiles, room } = c.get("container");
    const eventId = c.get("event").id;
    const id = crypto.randomUUID();
    await backdropFiles.put(eventId, id, bytes, detected.mime);
    await live.createBackdrop(eventId, { id, name, kind: detected.kind, mime: detected.mime, videoId: null });
    await room.notify(eventId, "backdrops");
    return c.json({ id, kind: detected.kind, mime: detected.mime }, 201);
  })
  .post("/backdrops/youtube", control, async (c) => {
    const input = await readBody(c, createYoutubeBackdropSchema);
    const videoId = parseVideoId(input.url);
    if (!videoId) {
      throw new ValidationError(
        "ลิงก์ YouTube ไม่ถูกต้อง",
        "Invalid YouTube URL or video ID",
        "INVALID_VIDEO"
      );
    }
    const { live, room } = c.get("container");
    const eventId = c.get("event").id;
    const id = crypto.randomUUID();
    await live.createBackdrop(eventId, { id, name: input.name, kind: "YOUTUBE", mime: null, videoId });
    await room.notify(eventId, "backdrops");
    return c.json({ id, videoId }, 201);
  })
  .get("/backdrops/:backdropId/file", crew, async (c) =>
    sendFile(c, await c.get("container").backdropFiles.get(c.get("event").id, c.req.param("backdropId")))
  )
  .patch("/backdrops/:backdropId", control, async (c) => {
    const { name } = await readBody(c, updateBackdropSchema);
    const { live, room } = c.get("container");
    const eventId = c.get("event").id;
    if (!(await live.updateBackdrop(eventId, c.req.param("backdropId"), name))) throw notFound();
    await room.notify(eventId, "backdrops");
    return c.json({ ok: true });
  })
  .delete("/backdrops/:backdropId", control, async (c) => {
    const { live, backdropFiles, room } = c.get("container");
    const eventId = c.get("event").id;
    const backdropId = c.req.param("backdropId");
    const removed = await live.deleteBackdrop(eventId, backdropId);
    if (!removed) throw notFound();
    if (removed.kind !== "YOUTUBE") await backdropFiles.remove(eventId, backdropId);
    await room.notify(eventId, "backdrops");
    return c.json({ ok: true });
  })

  /* ---------- Karaoke ---------- */
  .get("/songs", everyone, async (c) =>
    c.json(await c.get("container").live.listSongs(c.get("event").id, guestId(c)))
  )
  .get("/songs/search", everyone, async (c) => {
    const query = (c.req.query("q") ?? "").trim().toLowerCase().slice(0, 100);
    if (query.length < 2) return c.json({ available: true, results: [] } satisfies SongSearch);
    const { live, youtube, room } = c.get("container");
    const cached = await live.cachedSearch(query, new Date(Date.now() - SEARCH_CACHE_MS));
    if (cached) return c.json({ available: true, results: cached } satisfies SongSearch);
    // Each search spends 1% of the day's free quota, so one person cannot take it all
    const who = guestId(c) ?? c.get("actor").label;
    if (!(await room.allowAttempt(c.get("event").id, `search:${who}`, SEARCHES_PER_PERSON))) {
      throw new TooManyAttemptsError();
    }
    const results = await youtube.search(query);
    if (results) await live.cacheSearch(query, results);
    return c.json({ available: results !== null, results: results ?? [] } satisfies SongSearch);
  })
  .post("/songs", everyone, async (c) => {
    const input = await readBody(c, requestSongSchema);
    const { live, youtube, room } = c.get("container");
    const eventId = c.get("event").id;
    const actor = c.get("actor");
    const guest = actor.role === "GUEST" ? actor.guest : null;
    if (guest && !(await room.allowAttempt(eventId, `song:${guest.id}`, SONGS_PER_GUEST))) {
      throw new TooManyAttemptsError();
    }
    const videoId = parseVideoId(input.url);
    const video = videoId ? await youtube.lookup(videoId) : null;
    if (!video) {
      throw new ValidationError(
        "ใช้ลิงก์นี้ไม่ได้ ตรวจว่าเป็นลิงก์ YouTube และคลิปอนุญาตให้ฝังได้",
        "This link cannot be used. Check it is a YouTube video that allows embedding.",
        "INVALID_VIDEO"
      );
    }
    const songId = await live.addSong(eventId, {
      ...video,
      guestId: guest?.id ?? null,
      singer: input.singer || guestLabel(guest),
      duet: input.duet,
      // The team's own picks need no approval
      status: guest ? "PENDING" : "QUEUED"
    });
    await refreshQueue(c, [songId]);
    return c.json({ ok: true }, 201);
  })
  .post("/songs/bulk", reviewer, async (c) => {
    const { ids, action } = await readBody(c, bulkSongsSchema);
    const { live, room } = c.get("container");
    const eventId = c.get("event").id;
    const updatedIds = await live.bulkUpdateSongs(eventId, ids, action);
    if (updatedIds.length > 0) {
      await room.log(eventId, {
        kind: action === "APPROVE" ? "approved" : "rejected",
        text: `${updatedIds.length}`,
        actor: c.get("actor").label
      });
      await refreshQueue(c, updatedIds);
    }
    return c.json({ affected: updatedIds.length });
  })
  .patch("/songs/:songId", reviewer, async (c) => {
    const { action } = await readBody(c, updateSongSchema);
    const { live } = c.get("container");
    const eventId = c.get("event").id;
    const songId = c.req.param("songId");
    const replaced = action === "PLAY" ? (await live.stageQueue(eventId)).now?.songId : undefined;
    if (!(await live.updateSong(eventId, songId, action))) throw notFound();
    if (action === "APPROVE" || action === "REJECT") {
      await c.get("container").room.log(eventId, {
        kind: action === "APPROVE" ? "approved" : "rejected",
        text: (await live.findSong(eventId, songId))?.title ?? "",
        actor: c.get("actor").label
      });
    }
    await refreshQueue(c, [songId, ...(replaced && replaced !== songId ? [replaced] : [])]);
    return c.json({ ok: true });
  })
  .post("/songs/:songId/vote", guestOnly, async (c) => {
    const { live } = c.get("container");
    if (!(await live.toggleSongVote(c.get("event").id, c.req.param("songId"), guestOf(c).id))) throw notFound();
    await refreshQueue(c, [c.req.param("songId")]);
    return c.json({ ok: true });
  })

  /* ---------- Wall ---------- */
  .get("/wall", everyone, async (c) =>
    c.json(await c.get("container").live.listWall(c.get("event").id, true))
  )
  .get("/wall/all", reviewer, async (c) =>
    c.json(await c.get("container").live.listWall(c.get("event").id, false))
  )
  .post("/wall", guestOnly, async (c) => {
    const { text } = await readBody(c, createWallPostSchema);
    await addPost(c, text, null);
    return c.json({ ok: true }, 201);
  })
  .post("/wall/photo", guestOnly, async (c) => {
    const text = wallTextSchema.parse(c.req.query("text") ?? "");
    await addPost(c, text, await readImage(c));
    return c.json({ ok: true }, 201);
  })
  .get("/wall/photos/:photoId", everyone, async (c) => {
    const { live, wallFiles } = c.get("container");
    const eventId = c.get("event").id;
    const photoId = c.req.param("photoId");
    const post = await live.findWallPhoto(eventId, photoId);
    const actor = c.get("actor");
    const visible =
      post && (post.status === "APPROVED" || actor.role !== "GUEST" || post.guestId === actor.guest.id);
    return sendFile(c, visible ? await wallFiles.get(eventId, photoId) : null);
  })
  .post("/wall/bulk", reviewer, async (c) => {
    const { ids, status } = await readBody(c, bulkWallSchema);
    const { guests, live, room } = c.get("container");
    const eventId = c.get("event").id;
    const updated = await live.bulkReviewWall(eventId, ids, status);
    for (const post of updated) {
      if (status === "HIDDEN") {
        await room.tellGuests(eventId, { type: "wall_remove", id: post.id });
      } else {
        const { guestId: authorId, ...shown } = post;
        await room.tellGuests(eventId, { type: "wall_post", post: shown });
        const author = await guests.findById(eventId, authorId);
        if (author) {
          await room.award(eventId, { player: toPlayer(author), points: POINTS.wallPost, key: `wall:${post.id}` });
        }
      }
    }
    if (updated.length > 0) {
      await room.log(eventId, {
        kind: status === "APPROVED" ? "approved" : "rejected",
        text: `${updated.length}`,
        actor: c.get("actor").label
      });
      await room.notify(eventId, "wall");
    }
    return c.json({ affected: updated.length });
  })
  .patch("/wall/:postId", reviewer, async (c) => {
    const { status } = await readBody(c, reviewWallSchema);
    const { live, room } = c.get("container");
    const eventId = c.get("event").id;
    if (!(await live.reviewWallPost(eventId, c.req.param("postId"), status))) throw notFound();
    await room.log(eventId, {
      kind: status === "APPROVED" ? "approved" : "rejected",
      text: (await live.findWallPost(eventId, c.req.param("postId")))?.name ?? "",
      actor: c.get("actor").label
    });
    await publishPost(c, c.req.param("postId"));
    return c.json({ ok: true });
  })
  .delete("/wall/:postId", reviewer, async (c) => {
    const { live, wallFiles, room } = c.get("container");
    const eventId = c.get("event").id;
    const removed = await live.deleteWallPost(eventId, c.req.param("postId"), c.get("actor").label);
    if (!removed) throw notFound();
    if (removed.photoId) await wallFiles.remove(eventId, removed.photoId);
    await room.tellGuests(eventId, { type: "wall_remove", id: c.req.param("postId") });
    await room.notify(eventId, "wall");
    return c.json({ ok: true });
  })
  .post("/wall/panic", reviewer, async (c) => {
    const { hidden } = await readBody(c, wallPanicSchema);
    await c.get("container").room.patchState(c.get("event").id, { wallHidden: hidden });
    return c.json({ ok: true });
  })

  /* ---------- Run of show ---------- */
  .get("/cues", everyone, async (c) => c.json(await c.get("container").live.listCues(c.get("event").id)))
  .post("/cues", control, async (c) => {
    const { cues } = await readBody(c, addCuesSchema);
    const { live, room } = c.get("container");
    if (!(await live.addCues(c.get("event").id, cues))) {
      throw new ValidationError(
        `ลำดับงานมีได้ไม่เกิน ${MAX_CUES} ขั้นตอน`,
        `The run of show can have up to ${MAX_CUES} steps`,
        "TOO_MANY_CUES"
      );
    }
    await room.notify(c.get("event").id, "cues");
    return c.json({ ok: true }, 201);
  })
  .put("/cues/order", control, async (c) => {
    const { ids } = await readBody(c, orderCuesSchema);
    const { live, room } = c.get("container");
    await live.orderCues(c.get("event").id, ids);
    await room.notify(c.get("event").id, "cues");
    return c.json({ ok: true });
  })
  .patch("/cues/:cueId", control, async (c) => {
    const input = await readBody(c, updateCueSchema);
    const { live, room } = c.get("container");
    const eventId = c.get("event").id;
    const patch = {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.action !== undefined ? { action: input.action } : {})
    };
    if (!(await live.updateCue(eventId, c.req.param("cueId"), patch))) throw notFound();
    await room.notify(eventId, "cues");
    return c.json({ ok: true });
  })
  .delete("/cues/:cueId", control, async (c) => {
    const { live, room } = c.get("container");
    if (!(await live.deleteCue(c.get("event").id, c.req.param("cueId")))) throw notFound();
    await room.notify(c.get("event").id, "cues");
    return c.json({ ok: true });
  })
  .post("/cues/:cueId/run", control, async (c) =>
    c.json(await c.get("container").runCue.execute(c.get("event").id, c.req.param("cueId")))
  )

  /* ---------- Games ---------- */
  .get("/quiz", control, async (c) => c.json(await c.get("container").live.listQuestions(c.get("event").id)))
  .post("/quiz", control, async (c) => {
    const question = await readBody(c, createQuizQuestionSchema);
    const id = await c.get("container").live.createQuestion(c.get("event").id, question);
    return c.json({ id }, 201);
  })
  .post("/quiz/import", control, async (c) => {
    const { questions } = await readBody(c, importQuizQuestionsSchema);
    const imported = await c.get("container").live.importQuestions(c.get("event").id, questions);
    return c.json({ imported }, 201);
  })
  .patch("/quiz/:questionId", control, async (c) => {
    const question = await readBody(c, createQuizQuestionSchema);
    if (!(await c.get("container").live.updateQuestion(c.get("event").id, c.req.param("questionId"), question))) {
      throw notFound();
    }
    return c.json({ ok: true });
  })
  .delete("/quiz/:questionId", control, async (c) => {
    const { live } = c.get("container");
    if (!(await live.deleteQuestion(c.get("event").id, c.req.param("questionId")))) throw notFound();
    return c.json({ ok: true });
  })
  .post("/game", control, async (c) => {
    const command = await readBody(c, gameCommandSchema);
    const { live, room } = c.get("container");
    const eventId = c.get("event").id;
    const question =
      command.action === "start_quiz"
        ? (await live.listQuestions(eventId)).find((q) => q.id === command.questionId)
        : undefined;
    if (command.action === "start_quiz" && !question) throw notFound();
    const game = await room.game(eventId, command, question);
    if (command.action.startsWith("start_") && game) await room.log(eventId, { kind: "game", text: game.kind });
    // Keep the final standings once the game leaves the screens
    if (command.action === "end" && game) await live.saveResult(eventId, game);
    return c.json({ ok: true });
  });

async function addPost(c: Context<HonoAppEnv>, text: string, photo: { bytes: Uint8Array; type: string } | null) {
  const { live, wallFiles, room } = c.get("container");
  const event = c.get("event");
  const guest = guestOf(c);
  if (!(await room.allowAttempt(event.id, `wall:${guest.id}`, POSTS_PER_GUEST))) {
    throw new TooManyAttemptsError();
  }
  const photoId = photo ? crypto.randomUUID() : null;
  if (photo && photoId) await wallFiles.put(event.id, photoId, photo.bytes, photo.type);
  const { id } = await live.addWallPost(event.id, {
    guestId: guest.id,
    name: guest.name,
    text: maskProfanity(text, event.blockedWords),
    photoId,
    status: event.wallMode === "INSTANT" ? "APPROVED" : "PENDING"
  });
  await publishPost(c, id);
}

/** Shows or removes one post on every phone, and pays its author once it is up. */
async function publishPost(c: Context<HonoAppEnv>, postId: string) {
  const { guests, live, room } = c.get("container");
  const eventId = c.get("event").id;
  const post = await live.findWallPost(eventId, postId);
  if (!post) return;
  await room.notify(eventId, "wall");
  if (post.status === "PENDING") return;
  if (post.status === "HIDDEN") return room.tellGuests(eventId, { type: "wall_remove", id: postId });
  const { guestId: authorId, ...shown } = post;
  await room.tellGuests(eventId, { type: "wall_post", post: shown });
  const author = await guests.findById(eventId, authorId);
  if (author) {
    await room.award(eventId, { player: toPlayer(author), points: POINTS.wallPost, key: `wall:${postId}` });
  }
}

/** Phones get only the songs that changed; the team reads its list again. */
async function refreshQueue(c: Context<HonoAppEnv>, changed: string[]) {
  const { live, room } = c.get("container");
  const eventId = c.get("event").id;
  await room.patchState(eventId, { karaoke: await live.stageQueue(eventId) });
  for (const id of changed) {
    const song = await live.findSong(eventId, id);
    if (song?.status === "PENDING") continue;
    const isQueued = song?.status === "QUEUED" || song?.status === "PLAYING";
    await room.tellGuests(eventId, isQueued ? { type: "song", song } : { type: "song_remove", id });
  }
  await room.notify(eventId, "songs");
}

function guestId(c: Context<HonoAppEnv>): string | null {
  const actor = c.get("actor");
  return actor.role === "GUEST" ? actor.guest.id : null;
}

function guestOf(c: Context<HonoAppEnv>): GuestRecord {
  const actor = c.get("actor");
  if (actor.role !== "GUEST") throw new ForbiddenError();
  return actor.guest;
}

const guestLabel = (guest: GuestRecord | null) =>
  guest ? (guest.tableNo ? `${guest.name} (${guest.tableNo})` : guest.name) : "";

const notFound = () => new NotFoundError("ไม่พบรายการนี้", "Not found");
