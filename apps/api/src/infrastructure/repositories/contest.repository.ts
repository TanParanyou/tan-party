import { and, asc, count, countDistinct, desc, eq, inArray, ne, notExists, sql } from "drizzle-orm";
import { contestEntries, voteCategories, votes } from "@tan-party/db";
import type { ContestRepository } from "../../application/ports/contest.js";
import type { AppDatabase } from "../db/client.js";

const categoryFields = {
  id: voteCategories.id,
  name: voteCategories.name,
  quota: voteCategories.quota,
  blind: voteCategories.blind,
  status: voteCategories.status,
  revealStep: voteCategories.revealStep
};
const entryFields = {
  id: contestEntries.id,
  name: contestEntries.name,
  photoId: contestEntries.photoId,
  status: contestEntries.status
};

export function createContestRepository(db: AppDatabase): ContestRepository {
  const inCategory = (eventId: string, categoryId: string) =>
    and(eq(voteCategories.eventId, eventId), eq(voteCategories.id, categoryId));

  return {
    listCategories: async (eventId) =>
      db
        .select(categoryFields)
        .from(voteCategories)
        .where(eq(voteCategories.eventId, eventId))
        .orderBy(asc(voteCategories.createdAt)),
    findCategory: async (eventId, categoryId) =>
      (await db
        .select(categoryFields)
        .from(voteCategories)
        .where(inCategory(eventId, categoryId))
        .get()) ?? null,
    createCategory: async (eventId, input) => {
      const id = crypto.randomUUID();
      await db
        .insert(voteCategories)
        .values({ ...input, id, eventId, status: "DRAFT", createdAt: new Date() });
      return id;
    },
    updateCategory: async (eventId, categoryId, patch) => {
      const rows = await db
        .update(voteCategories)
        // Setting blind to itself keeps an empty patch valid
        .set({ blind: sql`${voteCategories.blind}`, ...patch })
        .where(
          and(
            inCategory(eventId, categoryId),
            patch.status === "OPEN" || patch.quota !== undefined
              ? eq(voteCategories.revealStep, 0)
              : undefined
          )
        )
        .returning({ id: voteCategories.id });
      return rows.length > 0;
    },
    deleteCategory: async (eventId, categoryId) => {
      const rows = await db
        .delete(voteCategories)
        .where(
          and(
            inCategory(eventId, categoryId),
            notExists(db.select().from(votes).where(eq(votes.categoryId, categoryId)))
          )
        )
        .returning({ id: voteCategories.id });
      return rows.length > 0;
    },
    advanceReveal: async (eventId, categoryId, step) => {
      const rows = await db
        .update(voteCategories)
        .set({ revealStep: step })
        .where(and(inCategory(eventId, categoryId), eq(voteCategories.revealStep, step - 1)))
        .returning({ id: voteCategories.id });
      return rows.length > 0;
    },

    listEntries: async (eventId, status) =>
      db
        .select(entryFields)
        .from(contestEntries)
        .where(
          and(eq(contestEntries.eventId, eventId), status ? eq(contestEntries.status, status) : undefined)
        )
        .orderBy(asc(contestEntries.createdAt)),
    findEntryByGuest: async (eventId, guestId) =>
      (await db
        .select(entryFields)
        .from(contestEntries)
        .where(and(eq(contestEntries.eventId, eventId), eq(contestEntries.guestId, guestId)))
        .get()) ?? null,
    findEntryByPhoto: async (eventId, photoId) =>
      (await db
        .select({ ...entryFields, guestId: contestEntries.guestId })
        .from(contestEntries)
        .where(and(eq(contestEntries.eventId, eventId), eq(contestEntries.photoId, photoId)))
        .get()) ?? null,
    saveEntry: async (eventId, { photoId, status, ...entry }) => {
      const rows = await db
        .insert(contestEntries)
        .values({ ...entry, photoId, status, id: crypto.randomUUID(), eventId, createdAt: new Date() })
        .onConflictDoUpdate({
          target: [contestEntries.eventId, contestEntries.guestId],
          set: { photoId, status },
          setWhere: ne(contestEntries.status, "APPROVED")
        })
        .returning({ id: contestEntries.id });
      return rows.length > 0;
    },
    reviewEntry: async (eventId, entryId, status) => {
      const rows = await db
        .update(contestEntries)
        .set({ status })
        .where(and(eq(contestEntries.eventId, eventId), eq(contestEntries.id, entryId)))
        .returning({ id: contestEntries.id });
      return rows.length > 0;
    },
    updateEntry: async (eventId, entryId, patch) => {
      const rows = await db
        .update(contestEntries)
        .set(patch)
        .where(and(eq(contestEntries.eventId, eventId), eq(contestEntries.id, entryId)))
        .returning({ id: contestEntries.id });
      return rows.length > 0;
    },
    deleteEntry: async (eventId, entryId) => {
      const existing = await db
        .select({ photoId: contestEntries.photoId })
        .from(contestEntries)
        .where(and(eq(contestEntries.eventId, eventId), eq(contestEntries.id, entryId)))
        .get();
      if (!existing) return "NOT_FOUND";
      const deleted = await db
        .delete(contestEntries)
        .where(
          and(
            eq(contestEntries.eventId, eventId),
            eq(contestEntries.id, entryId),
            notExists(db.select().from(votes).where(eq(votes.entryId, entryId)))
          )
        )
        .returning({ id: contestEntries.id });
      return deleted.length > 0 ? { photoId: existing.photoId } : "IN_USE";
    },
    bulkReviewEntries: async (eventId, ids, status) => {
      const rows = await db
        .update(contestEntries)
        .set({ status })
        .where(and(eq(contestEntries.eventId, eventId), inArray(contestEntries.id, ids)))
        .returning({ id: contestEntries.id });
      return rows.length;
    },

    castVote: async (eventId, guestId, { categoryId, entryId, selected }) => {
      if (!selected) {
        const { meta } = await db.run(sql`
          DELETE FROM votes
          WHERE category_id = ${categoryId} AND guest_id = ${guestId} AND entry_id = ${entryId}
            AND EXISTS (
              SELECT 1 FROM vote_categories c
              WHERE c.id = ${categoryId} AND c.event_id = ${eventId} AND c.status = 'OPEN'
            )
        `);
        return meta.changes > 0;
      }
      // One statement, so parallel taps cannot slip past the quota. Votes on hidden entries are refunded.
      const { meta } = await db.run(sql`
        INSERT OR IGNORE INTO votes (category_id, guest_id, entry_id)
        SELECT c.id, ${guestId}, e.id
        FROM vote_categories c JOIN contest_entries e ON e.event_id = c.event_id
        WHERE c.id = ${categoryId} AND c.event_id = ${eventId} AND c.status = 'OPEN'
          AND e.id = ${entryId} AND e.status = 'APPROVED'
          AND c.quota > (
            SELECT count(*) FROM votes v JOIN contest_entries ve ON ve.id = v.entry_id
            WHERE v.category_id = c.id AND v.guest_id = ${guestId} AND ve.status = 'APPROVED'
          )
      `);
      return meta.changes > 0;
    },
    votesOf: async (eventId, guestId) =>
      db
        .select({ categoryId: votes.categoryId, entryId: votes.entryId })
        .from(votes)
        .innerJoin(voteCategories, eq(voteCategories.id, votes.categoryId))
        .where(and(eq(voteCategories.eventId, eventId), eq(votes.guestId, guestId))),
    scores: async (eventId, categoryId) =>
      db
        .select({ ...entryFields, votes: count(votes.guestId) })
        .from(contestEntries)
        .leftJoin(votes, and(eq(votes.entryId, contestEntries.id), eq(votes.categoryId, categoryId)))
        .where(and(eq(contestEntries.eventId, eventId), eq(contestEntries.status, "APPROVED")))
        .groupBy(contestEntries.id)
        .orderBy(desc(count(votes.guestId)), asc(contestEntries.createdAt)),
    countVoters: async (eventId, categoryId) => {
      const row = await db
        .select({ voters: countDistinct(votes.guestId) })
        .from(votes)
        .innerJoin(voteCategories, eq(voteCategories.id, votes.categoryId))
        .where(inCategory(eventId, categoryId))
        .get();
      return row?.voters ?? 0;
    }
  };
}
