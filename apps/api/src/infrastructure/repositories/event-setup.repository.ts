import { asc, eq, sql, type SQL } from "drizzle-orm";
import { backdrops, cues, events, prizes, quizQuestions, sounds, voteCategories } from "@tan-party/db";
import type { CueAction } from "@tan-party/contracts";
import type { EventSetupRepository } from "../../application/ports/repositories.js";
import type { AppDatabase } from "../db/client.js";

/**
 * Every table is written with one statement over json_each: D1 caps both the bound parameters per
 * query and the queries per request, and an event can hold hundreds of rows.
 */
export function createEventSetupRepository(db: AppDatabase): EventSetupRepository {
  const rowsOf = (rows: object[]): SQL => sql`json_each(${JSON.stringify(rows)}) AS r`;

  return {
    copy: async (fromId, event) => {
      const [prizeRows, categoryRows, questionRows, soundRows, cueRows, backdropRows] = await Promise.all([
        db.select().from(prizes).where(eq(prizes.eventId, fromId)).orderBy(asc(prizes.createdAt)),
        db.select().from(voteCategories).where(eq(voteCategories.eventId, fromId)).orderBy(asc(voteCategories.createdAt)),
        db.select().from(quizQuestions).where(eq(quizQuestions.eventId, fromId)).orderBy(asc(quizQuestions.createdAt)),
        db.select().from(sounds).where(eq(sounds.eventId, fromId)).orderBy(asc(sounds.createdAt)),
        db.select().from(cues).where(eq(cues.eventId, fromId)).orderBy(asc(cues.position)),
        db.select().from(backdrops).where(eq(backdrops.eventId, fromId)).orderBy(asc(backdrops.createdAt))
      ]);
      const ids = new Map(
        [...prizeRows, ...categoryRows, ...questionRows, ...soundRows, ...backdropRows].map((row) => [
          row.id,
          crypto.randomUUID()
        ])
      );
      const fresh = <T extends { id: string; createdAt: Date }>(rows: T[]) =>
        rows.map((row) => ({ ...row, id: ids.get(row.id), createdAt: row.createdAt.getTime() }));
      const steps = cueRows.flatMap((cue) => {
        const action = pointToCopy(cue.action, ids);
        // The prize or question behind this step was deleted
        return action ? [{ id: crypto.randomUUID(), position: cue.position, title: cue.title, action }] : [];
      });

      await db.insert(events).values(event);
      try {
        await db.run(sql`
          INSERT INTO prizes (id, event_id, name, quantity, pool, department, photo_id, created_at)
          SELECT r.value ->> 'id', ${event.id}, r.value -> 'name', r.value ->> 'quantity', r.value ->> 'pool',
                 r.value ->> 'department', r.value ->> 'photoId', r.value ->> 'createdAt'
          FROM ${rowsOf(fresh(prizeRows))}`);
        await db.run(sql`
          INSERT INTO vote_categories (id, event_id, name, quota, blind, status, reveal_step, created_at)
          SELECT r.value ->> 'id', ${event.id}, r.value -> 'name', r.value ->> 'quota', r.value ->> 'blind',
                 'DRAFT', 0, r.value ->> 'createdAt'
          FROM ${rowsOf(fresh(categoryRows))}`);
        await db.run(sql`
          INSERT INTO quiz_questions (id, event_id, question, options, correct, seconds, created_at)
          SELECT r.value ->> 'id', ${event.id}, r.value ->> 'question', r.value -> 'options',
                 r.value ->> 'correct', r.value ->> 'seconds', r.value ->> 'createdAt'
          FROM ${rowsOf(fresh(questionRows))}`);
        await db.run(sql`
          INSERT INTO sounds (id, event_id, name, kind, created_at)
          SELECT r.value ->> 'id', ${event.id}, r.value ->> 'name', r.value ->> 'kind', r.value ->> 'createdAt'
          FROM ${rowsOf(fresh(soundRows))}`);
        await db.run(sql`
          INSERT INTO cues (id, event_id, position, title, action)
          SELECT r.value ->> 'id', ${event.id}, r.value ->> 'position', r.value ->> 'title', r.value -> 'action'
          FROM ${rowsOf(steps)}`);
        await db.run(sql`
          INSERT INTO backdrops (id, event_id, name, kind, mime, video_id, created_at)
          SELECT r.value ->> 'id', ${event.id}, r.value ->> 'name', r.value ->> 'kind',
                 r.value ->> 'mime', r.value ->> 'videoId', r.value ->> 'createdAt'
          FROM ${rowsOf(fresh(backdropRows))}`);
      } catch (error) {
        // drizzle cannot batch raw statements on D1, so a half-made copy is removed here
        await db.delete(events).where(eq(events.id, event.id));
        throw error;
      }
      return {
        sounds: soundRows.map((row) => ({ from: row.id, to: ids.get(row.id) ?? row.id })),
        prizePhotos: prizeRows.flatMap((row) => row.photoId ?? []),
        backdrops: backdropRows
          .filter((row) => row.kind !== "YOUTUBE")
          .map((row) => ({ from: row.id, to: ids.get(row.id) ?? row.id }))
      };
    },

    addBots: async (eventId, bots, posts) => {
      const now = Date.now();
      const wall = posts.flatMap((text, i) => {
        const bot = bots[i];
        return bot ? [{ id: crypto.randomUUID(), guestId: bot.id, name: bot.name, text }] : [];
      });
      // A device id is set so no real phone can take a simulated guest's name
      await db.run(sql`
          INSERT INTO guests (id, event_id, name, department, table_no, device_id, checked_in_at, created_at)
          SELECT r.value ->> 'id', ${eventId}, r.value ->> 'name', r.value ->> 'department',
                 r.value ->> 'table', 'bot', ${now}, ${now}
          FROM ${rowsOf(bots)}`);
      await db.run(sql`
          INSERT INTO wall_posts (id, event_id, guest_id, name, text, status, created_at)
          SELECT r.value ->> 'id', ${eventId}, r.value ->> 'guestId', r.value ->> 'name', r.value ->> 'text',
                 'APPROVED', ${now}
          FROM ${rowsOf(wall)}`);
    }
  };
}

function pointToCopy(action: CueAction, ids: Map<string, string>): CueAction | null {
  if (action.type === "prize") {
    const prizeId = ids.get(action.prizeId);
    return prizeId ? { ...action, prizeId } : null;
  }
  if (action.type === "vote") {
    const categoryId = ids.get(action.categoryId);
    return categoryId ? { ...action, categoryId } : null;
  }
  if (action.type === "game" && action.command.action === "start_quiz") {
    const questionId = ids.get(action.command.questionId);
    return questionId ? { ...action, command: { ...action.command, questionId } } : null;
  }
  return action;
}
