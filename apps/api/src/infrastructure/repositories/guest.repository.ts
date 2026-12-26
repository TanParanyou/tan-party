import { and, asc, count, eq, inArray, isNull, notExists, sql } from "drizzle-orm";
import {
  auditLogs,
  contestEntries,
  drawWinners,
  guests,
  songs,
  songVotes,
  votes,
  wallPosts
} from "@tan-party/db";
import type { GuestRecord, GuestRepository } from "../../application/ports/repositories.js";
import type { AppDatabase } from "../db/client.js";

const SEARCH_LIMIT = 8;

export function createGuestRepository(db: AppDatabase): GuestRepository {
  const inEvent = (eventId: string, guestId: string) =>
    and(eq(guests.eventId, eventId), eq(guests.id, guestId));

  const unusedGuest = (eventId: string) =>
    and(
      notExists(
        db
          .select()
          .from(drawWinners)
          .where(and(eq(drawWinners.eventId, eventId), eq(drawWinners.guestId, guests.id)))
      ),
      notExists(
        db
          .select()
          .from(contestEntries)
          .where(and(eq(contestEntries.eventId, eventId), eq(contestEntries.guestId, guests.id)))
      ),
      notExists(db.select().from(votes).where(eq(votes.guestId, guests.id))),
      notExists(
        db
          .select()
          .from(songs)
          .where(and(eq(songs.eventId, eventId), eq(songs.guestId, guests.id)))
      ),
      notExists(db.select().from(songVotes).where(eq(songVotes.guestId, guests.id))),
      notExists(
        db
          .select()
          .from(wallPosts)
          .where(and(eq(wallPosts.eventId, eventId), eq(wallPosts.guestId, guests.id)))
      )
    );

  return {
    /**
     * One statement for the whole file: D1 caps bound parameters per query and queries per request.
     * Re-importing updates guests by code and skips code-less rows that already exist.
     */
    importRows: async (eventId, rows) => {
      const json = JSON.stringify(rows.map((row) => ({ ...row, id: crypto.randomUUID() })));
      await db.run(sql`
        INSERT INTO guests (id, event_id, name, code, department, table_no, created_at)
        SELECT r.value ->> 'id', ${eventId}, r.value ->> 'name', r.value ->> 'code',
               r.value ->> 'department', r.value ->> 'tableNo', ${Date.now()}
        FROM json_each(${json}) AS r
        WHERE r.value ->> 'code' IS NOT NULL OR NOT EXISTS (
          SELECT 1 FROM guests g
          WHERE g.event_id = ${eventId} AND g.code IS NULL AND g.name = r.value ->> 'name'
            AND g.department IS (r.value ->> 'department')
        )
        ON CONFLICT (event_id, code) DO UPDATE SET
          name = excluded.name, department = excluded.department, table_no = excluded.table_no
      `);
    },

    createOne: async (eventId, row) => {
      const id = crypto.randomUUID();
      const now = new Date();
      try {
        await db.insert(guests).values({
          id,
          eventId,
          name: row.name,
          code: row.code,
          department: row.department,
          tableNo: row.tableNo,
          checkedInAt: row.checkedIn ? now : null,
          createdAt: now
        });
      } catch (error) {
        if (String(error).includes("UNIQUE constraint failed")) return null;
        throw error;
      }
      return {
        id,
        name: row.name,
        code: row.code,
        department: row.department,
        tableNo: row.tableNo,
        checkedInAt: row.checkedIn ? now.toISOString() : null,
        hasDevice: false
      };
    },

    update: async (eventId, guestId, row, actor) => {
      const existing = await db.select({ id: guests.id }).from(guests).where(inEvent(eventId, guestId)).get();
      if (!existing) return "NOT_FOUND";
      try {
        await db.batch([
          db
            .update(guests)
            .set({ name: row.name, code: row.code, department: row.department, tableNo: row.tableNo })
            .where(inEvent(eventId, guestId)),
          db.insert(auditLogs).values({
            id: crypto.randomUUID(),
            eventId,
            action: "GUEST_UPDATED",
            actor,
            detail: { names: [row.name] },
            createdAt: new Date()
          })
        ]);
        return "OK";
      } catch (error) {
        if (String(error).includes("UNIQUE constraint failed")) return "DUPLICATE_CODE";
        throw error;
      }
    },

    remove: async (eventId, guestId, actor) => {
      const existing = await db
        .select({ name: guests.name })
        .from(guests)
        .where(inEvent(eventId, guestId))
        .get();
      if (!existing) return "NOT_FOUND";
      const deleted = await db
        .delete(guests)
        .where(and(inEvent(eventId, guestId), unusedGuest(eventId)))
        .returning({ id: guests.id });
      if (deleted.length === 0) return "IN_USE";
      await db.insert(auditLogs).values({
        id: crypto.randomUUID(),
        eventId,
        action: "GUEST_DELETED",
        actor,
        detail: { names: [existing.name] },
        createdAt: new Date()
      });
      return "OK";
    },

    bulkCheckin: async (eventId, ids, checkedIn) => {
      const rows = await db
        .update(guests)
        .set({ checkedInAt: checkedIn ? sql`coalesce(${guests.checkedInAt}, ${Date.now()})` : null })
        .where(and(eq(guests.eventId, eventId), inArray(guests.id, ids)))
        .returning({ id: guests.id });
      return rows.length;
    },

    bulkDelete: async (eventId, ids, actor) => {
      const uniqueIds = [...new Set(ids)];
      const existing = await db
        .select({ total: count() })
        .from(guests)
        .where(and(eq(guests.eventId, eventId), inArray(guests.id, uniqueIds)))
        .get();
      const deleted = await db
        .delete(guests)
        .where(and(eq(guests.eventId, eventId), inArray(guests.id, uniqueIds), unusedGuest(eventId)))
        .returning({ id: guests.id });
      if (deleted.length > 0) {
        await db.insert(auditLogs).values({
          id: crypto.randomUUID(),
          eventId,
          action: "GUESTS_BULK_DELETED",
          actor,
          detail: { count: deleted.length },
          createdAt: new Date()
        });
      }
      const totalExisting = existing?.total ?? 0;
      return { affected: deleted.length, skipped: Math.max(0, totalExisting - deleted.length) };
    },

    list: async (eventId) => {
      const rows = await db
        .select()
        .from(guests)
        .where(eq(guests.eventId, eventId))
        .orderBy(asc(guests.name));
      return rows.map((row) => {
        const { deviceId: _device, ...guest } = toRecord(row);
        return guest;
      });
    },
    departments: async (eventId) => {
      const rows = await db
        .selectDistinct({ department: guests.department })
        .from(guests)
        .where(eq(guests.eventId, eventId))
        .orderBy(asc(guests.department));
      return rows.flatMap((row) => row.department ?? []);
    },
    counts: async (eventId) =>
      (await db
        .select({ total: count(), checkedIn: count(guests.checkedInAt) })
        .from(guests)
        .where(eq(guests.eventId, eventId))
        .get()) ?? { total: 0, checkedIn: 0 },
    sampleNames: async (eventId, limit) => {
      const rows = await db
        .select({ name: guests.name })
        .from(guests)
        .where(eq(guests.eventId, eventId))
        .orderBy(sql`${guests.checkedInAt} IS NULL, random()`)
        .limit(limit);
      return rows.map((row) => row.name);
    },
    search: async (eventId, query) =>
      db
        .select({ id: guests.id, name: guests.name, department: guests.department })
        .from(guests)
        .where(
          and(eq(guests.eventId, eventId), sql`instr(lower(${guests.name}), lower(${query})) > 0`)
        )
        .orderBy(asc(guests.name))
        .limit(SEARCH_LIMIT),

    findById: async (eventId, guestId) => {
      const row = await db.select().from(guests).where(inEvent(eventId, guestId)).get();
      return row ? toRecord(row) : null;
    },
    findByCode: async (eventId, code) => {
      const row = await db
        .select()
        .from(guests)
        .where(and(eq(guests.eventId, eventId), sql`${guests.code} = ${code} COLLATE NOCASE`))
        .get();
      return row ? toRecord(row) : null;
    },

    createOpen: async (eventId, name, deviceId) => {
      const id = crypto.randomUUID();
      const now = new Date();
      await db.insert(guests).values({ id, eventId, name, deviceId, checkedInAt: now, createdAt: now });
      return id;
    },
    claim: async (eventId, guestId, deviceId) => {
      const rows = await db
        .update(guests)
        .set({ deviceId, checkedInAt: sql`coalesce(${guests.checkedInAt}, ${Date.now()})` })
        .where(and(inEvent(eventId, guestId), isNull(guests.deviceId)))
        .returning({ id: guests.id });
      return rows.length > 0;
    },
    setCheckin: async (eventId, guestId, checkedIn) => {
      const rows = await db
        .update(guests)
        .set({ checkedInAt: checkedIn ? sql`coalesce(${guests.checkedInAt}, ${Date.now()})` : null })
        .where(inEvent(eventId, guestId))
        .returning({ id: guests.id });
      return rows.length > 0;
    },
    resetDevice: async (eventId, guestId, actor) => {
      const guest = await db.select().from(guests).where(inEvent(eventId, guestId)).get();
      if (!guest) return false;
      await db.batch([
        db.update(guests).set({ deviceId: null }).where(inEvent(eventId, guestId)),
        db.insert(auditLogs).values({
          id: crypto.randomUUID(),
          eventId,
          action: "DEVICE_RESET",
          actor,
          detail: { names: [guest.name] },
          createdAt: new Date()
        })
      ]);
      return true;
    }
  };
}

function toRecord(row: typeof guests.$inferSelect): GuestRecord {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    department: row.department,
    tableNo: row.tableNo,
    checkedInAt: row.checkedInAt?.toISOString() ?? null,
    hasDevice: row.deviceId !== null,
    deviceId: row.deviceId
  };
}
