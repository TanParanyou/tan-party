import { and, count, desc, eq, sql } from "drizzle-orm";
import { auditLogs, events, guests, staffAccess } from "@tan-party/db";
import type { EventRepository } from "../../application/ports/repositories.js";
import type { AppDatabase } from "../db/client.js";

export function createEventRepository(db: AppDatabase): EventRepository {
  return {
    create: async (event) => {
      await db.insert(events).values(event);
    },
    findById: async (eventId) =>
      (await db.select().from(events).where(eq(events.id, eventId)).get()) ?? null,
    findByCode: async (code) =>
      (await db.select().from(events).where(eq(events.code, code)).get()) ?? null,

    listByOwner: async (ownerId) => {
      const rows = await db
        .select({
          event: events,
          guestCount: count(guests.id),
          checkedInCount: count(guests.checkedInAt)
        })
        .from(events)
        .leftJoin(guests, eq(guests.eventId, events.id))
        .where(eq(events.ownerId, ownerId))
        .groupBy(events.id)
        .orderBy(desc(events.createdAt));
      return rows.map(({ event: { ownerId: _owner, createdAt, ...event }, ...counts }) => ({
        ...event,
        ...counts,
        createdAt: createdAt.toISOString()
      }));
    },

    update: async (eventId, patch) => {
      if (Object.keys(patch).length > 0) {
        await db.update(events).set(patch).where(eq(events.id, eventId));
      }
    },

    setLogo: async (eventId, logoId) => {
      await db.update(events).set({ logoId }).where(eq(events.id, eventId));
    },

    replaceStaffPin: async (eventId, role, pinHash, actor) => {
      const now = new Date();
      await db.batch([
        db
          .delete(staffAccess)
          .where(and(eq(staffAccess.eventId, eventId), eq(staffAccess.role, role))),
        db
          .insert(staffAccess)
          .values({ id: crypto.randomUUID(), eventId, role, pinHash, createdAt: now }),
        db.insert(auditLogs).values({
          id: crypto.randomUUID(),
          eventId,
          action: "PIN_ISSUED",
          actor,
          detail: { role },
          createdAt: now
        })
      ]);
    },
    findStaffByPin: async (eventId, pinHash) =>
      (await db
        .select({ id: staffAccess.id, role: staffAccess.role })
        .from(staffAccess)
        .where(and(eq(staffAccess.eventId, eventId), eq(staffAccess.pinHash, pinHash)))
        .get()) ?? null,
    listStaff: async (eventId) =>
      db
        .select({ id: staffAccess.id, role: staffAccess.role })
        .from(staffAccess)
        .where(eq(staffAccess.eventId, eventId))
        .orderBy(sql`${staffAccess.role}`),
    remove: async (eventId) => {
      await db.delete(events).where(eq(events.id, eventId));
    }
  };
}
