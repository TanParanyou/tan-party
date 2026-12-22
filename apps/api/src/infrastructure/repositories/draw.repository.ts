import { and, asc, count, desc, eq, isNotNull, notExists, sql } from "drizzle-orm";
import { auditLogs, drawWinners, guests, prizes } from "@tan-party/db";
import type { Prize } from "@tan-party/contracts";
import type { DrawRepository } from "../../application/ports/repositories.js";
import type { AppDatabase } from "../db/client.js";

const AUDIT_LIMIT = 100;

export function createDrawRepository(db: AppDatabase): DrawRepository {
  const selectPrizes = () =>
    db
      .select({ prize: prizes, won: count(drawWinners.id) })
      .from(prizes)
      .leftJoin(drawWinners, and(eq(drawWinners.prizeId, prizes.id), eq(drawWinners.status, "WON")))
      .groupBy(prizes.id)
      .orderBy(asc(prizes.createdAt))
      .$dynamic();
  const inEvent = (eventId: string, prizeId: string) =>
    and(eq(prizes.eventId, eventId), eq(prizes.id, prizeId));

  return {
    listPrizes: async (eventId) =>
      (await selectPrizes().where(eq(prizes.eventId, eventId))).map(toPrize),
    findPrize: async (eventId, prizeId) => {
      const [row] = await selectPrizes().where(inEvent(eventId, prizeId));
      return row ? toPrize(row) : null;
    },
    createPrize: async (eventId, prize) => {
      const id = crypto.randomUUID();
      await db.insert(prizes).values({ ...prize, id, eventId, createdAt: new Date() });
      return id;
    },
    deletePrize: async (eventId, prizeId) => {
      const rows = await db
        .delete(prizes)
        .where(
          and(
            inEvent(eventId, prizeId),
            notExists(db.select().from(drawWinners).where(eq(drawWinners.prizeId, prizeId)))
          )
        )
        .returning({ id: prizes.id });
      return rows.length > 0;
    },

    usedSlots: async (eventId, prizeId) => {
      const rows = await db
        .select({ slot: drawWinners.slot })
        .from(drawWinners)
        .where(
          and(
            eq(drawWinners.eventId, eventId),
            eq(drawWinners.prizeId, prizeId),
            eq(drawWinners.status, "WON")
          )
        );
      return rows.map((row) => row.slot);
    },
    eligible: async (eventId, prize) =>
      db
        .select({
          id: guests.id,
          name: guests.name,
          department: guests.department,
          tableNo: guests.tableNo
        })
        .from(guests)
        .where(
          and(
            eq(guests.eventId, eventId),
            // Only guests in the room can win, unless the organizer opened the prize to everyone
            prize.pool === "ALL" ? undefined : isNotNull(guests.checkedInAt),
            prize.pool === "DEPARTMENT" ? eq(guests.department, prize.department ?? "") : undefined,
            notExists(
              db
                .select()
                .from(drawWinners)
                .where(and(eq(drawWinners.eventId, eventId), eq(drawWinners.guestId, guests.id)))
            )
          )
        ),
    findWinner: async (eventId, winnerId) =>
      (await db
        .select({
          id: drawWinners.id,
          prizeId: drawWinners.prizeId,
          slot: drawWinners.slot,
          status: drawWinners.status,
          name: guests.name
        })
        .from(drawWinners)
        .innerJoin(guests, eq(guests.id, drawWinners.guestId))
        .where(and(eq(drawWinners.eventId, eventId), eq(drawWinners.id, winnerId)))
        .get()) ?? null,

    commit: async ({ eventId, prizeId, winners, forfeitWinnerId, audits }) => {
      const now = new Date();
      try {
        await db.batch([
          db
            .update(drawWinners)
            .set({ status: "FORFEITED" })
            .where(and(eq(drawWinners.eventId, eventId), eq(drawWinners.id, forfeitWinnerId ?? ""))),
          ...(winners.length > 0
            ? [
                db.insert(drawWinners).values(
                  winners.map(({ id, guestId, slot }) => ({
                    id,
                    guestId,
                    slot,
                    eventId,
                    prizeId,
                    status: "WON" as const,
                    drawnAt: now
                  }))
                )
              ]
            : []),
          db
            .insert(auditLogs)
            .values(
              audits.map((audit) => ({ ...audit, id: crypto.randomUUID(), eventId, createdAt: now }))
            )
        ]);
        return true;
      } catch (error) {
        if (String(error).includes("UNIQUE constraint failed")) return false;
        throw error;
      }
    },

    history: async (eventId) => {
      // Not db.batch: D1 batches collapse same-named columns from joins (guest name / prize name)
      const [winners, audit] = await Promise.all([
        db
          .select({
            id: drawWinners.id,
            guestId: drawWinners.guestId,
            name: guests.name,
            department: guests.department,
            tableNo: guests.tableNo,
            prizeId: drawWinners.prizeId,
            prizeName: prizes.name,
            status: drawWinners.status,
            drawnAt: drawWinners.drawnAt
          })
          .from(drawWinners)
          .innerJoin(guests, eq(guests.id, drawWinners.guestId))
          .innerJoin(prizes, eq(prizes.id, drawWinners.prizeId))
          .where(eq(drawWinners.eventId, eventId))
          .orderBy(desc(drawWinners.drawnAt), asc(drawWinners.slot)),
        db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.eventId, eventId))
          .orderBy(desc(auditLogs.createdAt), sql`rowid desc`)
          .limit(AUDIT_LIMIT)
      ]);
      return {
        winners: winners.map((row) => ({ ...row, drawnAt: row.drawnAt.toISOString() })),
        audit: audit.map(({ eventId: _event, createdAt, ...entry }) => ({
          ...entry,
          createdAt: createdAt.toISOString()
        }))
      };
    },
    winsOf: async (eventId, guestId) =>
      db
        .select({ id: drawWinners.id, prizeName: prizes.name })
        .from(drawWinners)
        .innerJoin(prizes, eq(prizes.id, drawWinners.prizeId))
        .where(
          and(
            eq(drawWinners.eventId, eventId),
            eq(drawWinners.guestId, guestId),
            eq(drawWinners.status, "WON")
          )
        )
  };
}

function toPrize({ prize, won }: { prize: typeof prizes.$inferSelect; won: number }): Prize {
  return {
    id: prize.id,
    name: prize.name,
    quantity: prize.quantity,
    remaining: prize.quantity - won,
    pool: prize.pool,
    department: prize.department
  };
}
