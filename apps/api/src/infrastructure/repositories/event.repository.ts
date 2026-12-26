import { and, asc, count, desc, eq, or, sql } from "drizzle-orm";
import {
  auditLogs,
  contestEntries,
  drawWinners,
  eventMembers,
  events,
  guests,
  prizes,
  songs,
  staffAccess,
  users,
  voteCategories,
  wallPosts
} from "@tan-party/db";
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

    listForUser: async (userId) => {
      const rows = await db
        .select({
          event: events,
          guestCount: count(guests.id),
          checkedInCount: count(guests.checkedInAt),
          memberRole: eventMembers.role
        })
        .from(events)
        .leftJoin(guests, eq(guests.eventId, events.id))
        .leftJoin(
          eventMembers,
          and(eq(eventMembers.eventId, events.id), eq(eventMembers.userId, userId))
        )
        .where(or(eq(events.ownerId, userId), eq(eventMembers.userId, userId)))
        .groupBy(events.id, eventMembers.role)
        .orderBy(desc(events.createdAt));
      return rows.map(({ event: { ownerId, blockedWords: _blocked, createdAt, ...event }, memberRole, ...counts }) => ({
        ...event,
        ...counts,
        myRole: ownerId === userId ? "OWNER" : (memberRole ?? "CHECKIN"),
        createdAt: createdAt.toISOString()
      }));
    },

    update: async (eventId, patch, actor) => {
      if (Object.keys(patch).length === 0) return;
      if (actor) {
        await db.batch([
          db.update(events).set(patch).where(eq(events.id, eventId)),
          db.insert(auditLogs).values({
            id: crypto.randomUUID(),
            eventId,
            action: "EVENT_SETTINGS_UPDATED",
            actor,
            detail: {},
            createdAt: new Date()
          })
        ]);
      } else {
        await db.update(events).set(patch).where(eq(events.id, eventId));
      }
    },

    listAudit: async (eventId, limit = 500) => {
      const rows = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.eventId, eventId))
        .orderBy(desc(auditLogs.createdAt), sql`rowid desc`)
        .limit(limit);
      return rows.map(({ eventId: _event, createdAt, ...entry }) => ({
        ...entry,
        createdAt: createdAt.toISOString()
      }));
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
    revokeStaffPin: async (eventId, role, actor) => {
      const existing = await db
        .select({ id: staffAccess.id })
        .from(staffAccess)
        .where(and(eq(staffAccess.eventId, eventId), eq(staffAccess.role, role)))
        .get();
      if (!existing) return false;
      const now = new Date();
      await db.batch([
        db
          .delete(staffAccess)
          .where(and(eq(staffAccess.eventId, eventId), eq(staffAccess.role, role))),
        db.insert(auditLogs).values({
          id: crypto.randomUUID(),
          eventId,
          action: "PIN_REVOKED",
          actor,
          detail: { role },
          createdAt: now
        })
      ]);
      return true;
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

    findMember: async (eventId, userId) =>
      (await db
        .select({ role: eventMembers.role })
        .from(eventMembers)
        .where(and(eq(eventMembers.eventId, eventId), eq(eventMembers.userId, userId)))
        .get()) ?? null,
    findUserByEmail: async (email) =>
      (await db
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(sql`lower(${users.email}) = lower(${email})`)
        .get()) ?? null,
    getTeam: async (eventId) => {
      const ownerRow = await db
        .select({ userId: users.id, name: users.name, email: users.email })
        .from(events)
        .innerJoin(users, eq(users.id, events.ownerId))
        .where(eq(events.id, eventId))
        .get();
      if (!ownerRow) return null;
      const memberRows = await db
        .select({
          userId: eventMembers.userId,
          name: users.name,
          email: users.email,
          role: eventMembers.role,
          addedBy: eventMembers.addedBy,
          createdAt: eventMembers.createdAt
        })
        .from(eventMembers)
        .innerJoin(users, eq(users.id, eventMembers.userId))
        .where(eq(eventMembers.eventId, eventId))
        .orderBy(asc(eventMembers.createdAt));
      return {
        owner: ownerRow,
        members: memberRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))
      };
    },
    addMember: async (eventId, userId, userName, role, actor) => {
      const now = new Date();
      try {
        await db.batch([
          db.insert(eventMembers).values({
            id: crypto.randomUUID(),
            eventId,
            userId,
            role,
            addedBy: actor,
            createdAt: now
          }),
          db.insert(auditLogs).values({
            id: crypto.randomUUID(),
            eventId,
            action: "MEMBER_ADDED",
            actor,
            detail: { names: [userName], role },
            createdAt: now
          })
        ]);
        return true;
      } catch (error) {
        if (String(error).includes("UNIQUE constraint failed")) return false;
        throw error;
      }
    },
    updateMemberRole: async (eventId, userId, role, actor) => {
      const existing = await db
        .select({ name: users.name })
        .from(eventMembers)
        .innerJoin(users, eq(users.id, eventMembers.userId))
        .where(and(eq(eventMembers.eventId, eventId), eq(eventMembers.userId, userId)))
        .get();
      if (!existing) return false;
      const now = new Date();
      await db.batch([
        db
          .update(eventMembers)
          .set({ role })
          .where(and(eq(eventMembers.eventId, eventId), eq(eventMembers.userId, userId))),
        db.insert(auditLogs).values({
          id: crypto.randomUUID(),
          eventId,
          action: "MEMBER_ROLE_CHANGED",
          actor,
          detail: { names: [existing.name], role },
          createdAt: now
        })
      ]);
      return true;
    },
    removeMember: async (eventId, userId, actor) => {
      const existing = await db
        .select({ name: users.name, role: eventMembers.role })
        .from(eventMembers)
        .innerJoin(users, eq(users.id, eventMembers.userId))
        .where(and(eq(eventMembers.eventId, eventId), eq(eventMembers.userId, userId)))
        .get();
      if (!existing) return false;
      const now = new Date();
      await db.batch([
        db
          .delete(eventMembers)
          .where(and(eq(eventMembers.eventId, eventId), eq(eventMembers.userId, userId))),
        db.insert(auditLogs).values({
          id: crypto.randomUUID(),
          eventId,
          action: "MEMBER_REMOVED",
          actor,
          detail: { names: [existing.name], role: existing.role },
          createdAt: now
        })
      ]);
      return true;
    },
    remove: async (eventId) => {
      // Delete referencing rows first so live events with winners/votes/posts can be removed cleanly.
      await db.batch([
        db.delete(drawWinners).where(eq(drawWinners.eventId, eventId)),
        db.delete(wallPosts).where(eq(wallPosts.eventId, eventId)),
        db.delete(voteCategories).where(eq(voteCategories.eventId, eventId)),
        db.delete(contestEntries).where(eq(contestEntries.eventId, eventId)),
        db.delete(songs).where(eq(songs.eventId, eventId)),
        db.delete(prizes).where(eq(prizes.eventId, eventId)),
        db.delete(guests).where(eq(guests.eventId, eventId)),
        db.delete(events).where(eq(events.id, eventId))
      ]);
    }
  };
}
