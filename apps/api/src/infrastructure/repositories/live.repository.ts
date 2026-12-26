import { and, asc, desc, eq, gt, inArray, isNotNull, max, count, sql } from "drizzle-orm";
import { MAX_CUES } from "@tan-party/contracts";
import {
  auditLogs,
  backdrops,
  cues,
  gameResults,
  quizQuestions,
  songs,
  songVotes,
  sounds,
  wallPosts,
  youtubeCache
} from "@tan-party/db";
import type { LiveRepository } from "../../application/ports/live.js";
import type { AppDatabase } from "../db/client.js";

const WALL_LIMIT = 100;

export function createLiveRepository(db: AppDatabase): LiveRepository {
  const votes = sql<number>`(select count(*) from song_votes v where v.song_id = songs.id)`;
  // The order of the queue: what the MC pushed up, then what guests upvoted, then first come
  const queueOrder = [desc(songs.bump), desc(votes), asc(songs.createdAt)] as const;
  const songFields = {
    id: songs.id,
    videoId: songs.videoId,
    title: songs.title,
    singer: songs.singer,
    duet: songs.duet,
    status: songs.status,
    bump: songs.bump,
    createdAt: songs.createdAt,
    votes
  };
  const wallFields = {
    id: wallPosts.id,
    name: wallPosts.name,
    text: wallPosts.text,
    photoId: wallPosts.photoId,
    status: wallPosts.status
  };
  const songIn = (eventId: string, songId: string) => and(eq(songs.eventId, eventId), eq(songs.id, songId));
  const postIn = (eventId: string, postId: string) =>
    and(eq(wallPosts.eventId, eventId), eq(wallPosts.id, postId));

  return {
    listSounds: (eventId) =>
      db
        .select({ id: sounds.id, name: sounds.name, kind: sounds.kind })
        .from(sounds)
        .where(eq(sounds.eventId, eventId))
        .orderBy(asc(sounds.createdAt)),
    createSound: async (eventId, sound) => {
      await db.insert(sounds).values({ ...sound, eventId, createdAt: new Date() });
    },
    updateSound: async (eventId, soundId, patch) =>
      (
        await db
          .update(sounds)
          .set(patch)
          .where(and(eq(sounds.eventId, eventId), eq(sounds.id, soundId)))
          .returning({ id: sounds.id })
      ).length > 0,
    deleteSound: async (eventId, soundId) =>
      (await db.delete(sounds).where(and(eq(sounds.eventId, eventId), eq(sounds.id, soundId))).returning()).length > 0,

    listBackdrops: (eventId) =>
      db
        .select({
          id: backdrops.id,
          name: backdrops.name,
          kind: backdrops.kind,
          mime: backdrops.mime,
          videoId: backdrops.videoId
        })
        .from(backdrops)
        .where(eq(backdrops.eventId, eventId))
        .orderBy(desc(backdrops.createdAt)),
    createBackdrop: async (eventId, item) => {
      await db.insert(backdrops).values({ ...item, eventId, createdAt: new Date() });
    },
    updateBackdrop: async (eventId, backdropId, name) =>
      (
        await db
          .update(backdrops)
          .set({ name })
          .where(and(eq(backdrops.eventId, eventId), eq(backdrops.id, backdropId)))
          .returning({ id: backdrops.id })
      ).length > 0,
    deleteBackdrop: async (eventId, backdropId) => {
      const removed = await db
        .delete(backdrops)
        .where(and(eq(backdrops.eventId, eventId), eq(backdrops.id, backdropId)))
        .returning({ kind: backdrops.kind });
      return removed[0] ?? null;
    },

    listSongs: async (eventId, guestId) => {
      const rows = await db
        .select({
          ...songFields,
          guestId: songs.guestId,
          voted: sql<number>`exists(select 1 from song_votes v where v.song_id = songs.id and v.guest_id = ${guestId})`
        })
        .from(songs)
        .where(and(eq(songs.eventId, eventId), inArray(songs.status, ["PENDING", "QUEUED", "PLAYING"])))
        .orderBy(...queueOrder);
      return rows.map(({ guestId: owner, voted, ...song }) => ({
        ...song,
        createdAt: song.createdAt.getTime(),
        voted: Boolean(voted),
        mine: owner !== null && owner === guestId
      }));
    },
    findSong: async (eventId, songId) => {
      const row = await db.select(songFields).from(songs).where(songIn(eventId, songId)).get();
      return row ? { ...row, createdAt: row.createdAt.getTime() } : null;
    },
    addSong: async (eventId, song) => {
      const id = crypto.randomUUID();
      await db.insert(songs).values({ ...song, id, eventId, createdAt: new Date() });
      return id;
    },
    updateSong: async (eventId, songId, action) => {
      const found = await db.select({ id: songs.id }).from(songs).where(songIn(eventId, songId)).get();
      if (!found) return false;
      if (action === "TOP") {
        await db.update(songs).set({ bump: Math.floor(Date.now() / 1000) }).where(songIn(eventId, songId));
        return true;
      }
      const status = { APPROVE: "QUEUED", REJECT: "REJECTED", PLAY: "PLAYING", DONE: "DONE" } as const;
      // Only one song plays at a time
      if (action === "PLAY") {
        await db
          .update(songs)
          .set({ status: "DONE" })
          .where(and(eq(songs.eventId, eventId), eq(songs.status, "PLAYING")));
      }
      await db.update(songs).set({ status: status[action] }).where(songIn(eventId, songId));
      return true;
    },
    bulkUpdateSongs: async (eventId, ids, action) => {
      const status = action === "APPROVE" ? "QUEUED" : "REJECTED";
      const rows = await db
        .update(songs)
        .set({ status })
        .where(and(eq(songs.eventId, eventId), eq(songs.status, "PENDING"), inArray(songs.id, ids)))
        .returning({ id: songs.id });
      return rows.map((row) => row.id);
    },
    toggleSongVote: async (eventId, songId, guestId) => {
      const song = await db.select({ id: songs.id }).from(songs).where(songIn(eventId, songId)).get();
      if (!song) return false;
      const mine = and(eq(songVotes.songId, songId), eq(songVotes.guestId, guestId));
      const removed = await db.delete(songVotes).where(mine).returning();
      if (removed.length === 0) await db.insert(songVotes).values({ songId, guestId }).onConflictDoNothing();
      return true;
    },
    stageQueue: async (eventId) => {
      const rows = await db
        .select({
          songId: songs.id,
          videoId: songs.videoId,
          title: songs.title,
          singer: songs.singer,
          duet: songs.duet,
          status: songs.status
        })
        .from(songs)
        .where(and(eq(songs.eventId, eventId), inArray(songs.status, ["QUEUED", "PLAYING"])))
        .orderBy(...queueOrder);
      const playing = rows.find((row) => row.status === "PLAYING");
      return {
        now: playing
          ? {
              songId: playing.songId,
              videoId: playing.videoId,
              title: playing.title,
              singer: playing.singer,
              duet: playing.duet
            }
          : null,
        next: rows
          .filter((row) => row.status === "QUEUED")
          .slice(0, 5)
          .map(({ songId, title, singer }) => ({ songId, title, singer }))
      };
    },
    cachedSearch: async (query, newerThan) =>
      (
        await db
          .select({ results: youtubeCache.results })
          .from(youtubeCache)
          .where(and(eq(youtubeCache.query, query), gt(youtubeCache.createdAt, newerThan)))
          .get()
      )?.results ?? null,
    cacheSearch: async (query, results) => {
      const row = { query, results, createdAt: new Date() };
      await db.insert(youtubeCache).values(row).onConflictDoUpdate({ target: youtubeCache.query, set: row });
    },

    listWall: (eventId, approvedOnly) =>
      db
        .select(wallFields)
        .from(wallPosts)
        .where(
          and(eq(wallPosts.eventId, eventId), approvedOnly ? eq(wallPosts.status, "APPROVED") : undefined)
        )
        .orderBy(desc(wallPosts.createdAt))
        .limit(WALL_LIMIT),
    findWallPost: async (eventId, postId) =>
      (await db
        .select({ ...wallFields, guestId: wallPosts.guestId })
        .from(wallPosts)
        .where(postIn(eventId, postId))
        .get()) ?? null,
    listWallPhotos: async (eventId) => {
      const rows = await db
        .select({ photoId: wallPosts.photoId, name: wallPosts.name })
        .from(wallPosts)
        .where(and(eq(wallPosts.eventId, eventId), eq(wallPosts.status, "APPROVED"), isNotNull(wallPosts.photoId)))
        .orderBy(asc(wallPosts.createdAt));
      return rows.flatMap(({ photoId, name }) => (photoId ? [{ photoId, name }] : []));
    },
    addWallPost: async (eventId, { guestId, ...post }) => {
      const id = crypto.randomUUID();
      await db.insert(wallPosts).values({ ...post, id, guestId, eventId, createdAt: new Date() });
      return { ...post, id };
    },
    reviewWallPost: async (eventId, postId, status) =>
      (await db.update(wallPosts).set({ status }).where(postIn(eventId, postId)).returning()).length > 0,
    bulkReviewWall: async (eventId, ids, status) =>
      db
        .update(wallPosts)
        .set({ status })
        .where(and(eq(wallPosts.eventId, eventId), inArray(wallPosts.id, ids)))
        .returning({ ...wallFields, guestId: wallPosts.guestId }),
    deleteWallPost: async (eventId, postId, actor) => {
      const post = await db.select().from(wallPosts).where(postIn(eventId, postId)).get();
      if (!post) return null;
      await db.batch([
        db.delete(wallPosts).where(postIn(eventId, postId)),
        db.insert(auditLogs).values({
          id: crypto.randomUUID(),
          eventId,
          action: "WALL_DELETE",
          actor,
          detail: { names: [post.name] },
          createdAt: new Date()
        })
      ]);
      return { photoId: post.photoId };
    },
    findWallPhoto: async (eventId, photoId) =>
      (await db
        .select({ guestId: wallPosts.guestId, status: wallPosts.status })
        .from(wallPosts)
        .where(and(eq(wallPosts.eventId, eventId), eq(wallPosts.photoId, photoId)))
        .get()) ?? null,

    listQuestions: (eventId) =>
      db
        .select({
          id: quizQuestions.id,
          question: quizQuestions.question,
          options: quizQuestions.options,
          correct: quizQuestions.correct,
          seconds: quizQuestions.seconds
        })
        .from(quizQuestions)
        .where(eq(quizQuestions.eventId, eventId))
        .orderBy(asc(quizQuestions.createdAt)),
    createQuestion: async (eventId, question) => {
      const id = crypto.randomUUID();
      await db.insert(quizQuestions).values({ ...question, id, eventId, createdAt: new Date() });
      return id;
    },
    updateQuestion: async (eventId, questionId, question) =>
      (
        await db
          .update(quizQuestions)
          .set(question)
          .where(and(eq(quizQuestions.eventId, eventId), eq(quizQuestions.id, questionId)))
          .returning({ id: quizQuestions.id })
      ).length > 0,
    importQuestions: async (eventId, questions) => {
      const now = Date.now();
      const rows = questions.map((q) => ({ ...q, id: crypto.randomUUID(), createdAt: now }));
      await db.run(sql`
        INSERT INTO quiz_questions (id, event_id, question, options, correct, seconds, created_at)
        SELECT r.value ->> 'id', ${eventId}, r.value ->> 'question', r.value -> 'options',
               r.value ->> 'correct', r.value ->> 'seconds', r.value ->> 'createdAt'
        FROM json_each(${JSON.stringify(rows)}) AS r`);
      return questions.length;
    },
    deleteQuestion: async (eventId, questionId) =>
      (
        await db
          .delete(quizQuestions)
          .where(and(eq(quizQuestions.eventId, eventId), eq(quizQuestions.id, questionId)))
          .returning()
      ).length > 0,
    saveResult: async (eventId, result) => {
      await db.insert(gameResults).values({ id: crypto.randomUUID(), eventId, result, createdAt: new Date() });
    },
    listResults: async (eventId) => {
      const rows = await db
        .select({ id: gameResults.id, result: gameResults.result, createdAt: gameResults.createdAt })
        .from(gameResults)
        .where(eq(gameResults.eventId, eventId))
        .orderBy(asc(gameResults.createdAt));
      return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
    },

    listCues: (eventId) =>
      db
        .select({ id: cues.id, title: cues.title, action: cues.action })
        .from(cues)
        .where(eq(cues.eventId, eventId))
        .orderBy(asc(cues.position)),
    addCues: async (eventId, added) => {
      const now = await db
        .select({ total: count(), last: max(cues.position) })
        .from(cues)
        .where(eq(cues.eventId, eventId))
        .get();
      if ((now?.total ?? 0) + added.length > MAX_CUES) return false;
      const rows = added.map((cue, i) => ({ ...cue, id: crypto.randomUUID(), position: (now?.last ?? 0) + i + 1 }));
      // One statement: D1 caps the bound parameters per query
      await db.run(sql`
        INSERT INTO cues (id, event_id, position, title, action)
        SELECT r.value ->> 'id', ${eventId}, r.value ->> 'position', r.value ->> 'title', r.value -> 'action'
        FROM json_each(${JSON.stringify(rows)}) AS r`);
      return true;
    },
    updateCue: async (eventId, cueId, patch) =>
      (
        await db
          .update(cues)
          .set(patch)
          .where(and(eq(cues.eventId, eventId), eq(cues.id, cueId)))
          .returning({ id: cues.id })
      ).length > 0,
    deleteCue: async (eventId, cueId) =>
      (await db.delete(cues).where(and(eq(cues.eventId, eventId), eq(cues.id, cueId))).returning()).length > 0,
    orderCues: async (eventId, ids) => {
      await db.run(sql`
        UPDATE cues SET position = o.key + 1
        FROM json_each(${JSON.stringify(ids)}) AS o
        WHERE cues.id = o.value AND cues.event_id = ${eventId}`);
    }
  };
}
