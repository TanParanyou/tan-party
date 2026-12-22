import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import {
  auditLogs,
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
    deleteSound: async (eventId, soundId) =>
      (await db.delete(sounds).where(and(eq(sounds.eventId, eventId), eq(sounds.id, soundId))).returning()).length > 0,

    listSongs: async (eventId, guestId) => {
      const rows = await db
        .select({
          id: songs.id,
          videoId: songs.videoId,
          title: songs.title,
          singer: songs.singer,
          duet: songs.duet,
          status: songs.status,
          guestId: songs.guestId,
          votes,
          voted: sql<number>`exists(select 1 from song_votes v where v.song_id = songs.id and v.guest_id = ${guestId})`
        })
        .from(songs)
        .where(and(eq(songs.eventId, eventId), inArray(songs.status, ["PENDING", "QUEUED", "PLAYING"])))
        .orderBy(...queueOrder);
      return rows.map(({ guestId: owner, voted, ...song }) => ({
        ...song,
        voted: Boolean(voted),
        mine: owner !== null && owner === guestId
      }));
    },
    addSong: async (eventId, song) => {
      await db.insert(songs).values({ ...song, id: crypto.randomUUID(), eventId, createdAt: new Date() });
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
        .select({
          id: wallPosts.id,
          name: wallPosts.name,
          text: wallPosts.text,
          photoId: wallPosts.photoId,
          status: wallPosts.status
        })
        .from(wallPosts)
        .where(
          and(eq(wallPosts.eventId, eventId), approvedOnly ? eq(wallPosts.status, "APPROVED") : undefined)
        )
        .orderBy(desc(wallPosts.createdAt))
        .limit(WALL_LIMIT),
    addWallPost: async (eventId, post) => {
      await db.insert(wallPosts).values({ ...post, id: crypto.randomUUID(), eventId, createdAt: new Date() });
    },
    reviewWallPost: async (eventId, postId, status) =>
      (await db.update(wallPosts).set({ status }).where(postIn(eventId, postId)).returning()).length > 0,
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
    deleteQuestion: async (eventId, questionId) =>
      (
        await db
          .delete(quizQuestions)
          .where(and(eq(quizQuestions.eventId, eventId), eq(quizQuestions.id, questionId)))
          .returning()
      ).length > 0,
    saveResult: async (eventId, result) => {
      await db.insert(gameResults).values({ id: crypto.randomUUID(), eventId, result, createdAt: new Date() });
    }
  };
}
