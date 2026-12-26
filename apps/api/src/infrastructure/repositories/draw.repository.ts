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

  const poolGuests = (eventId: string) =>
    db
      .select({ checkedInAt: guests.checkedInAt, department: guests.department })
      .from(guests)
      .where(
        and(
          eq(guests.eventId, eventId),
          notExists(
            db
              .select()
              .from(drawWinners)
              .where(and(eq(drawWinners.eventId, eventId), eq(drawWinners.guestId, guests.id)))
          )
        )
      );

  return {
    listPrizes: async (eventId) => {
      const [rows, pool] = await Promise.all([
        selectPrizes().where(eq(prizes.eventId, eventId)),
        poolGuests(eventId)
      ]);
      return rows.map((row) => toPrize(row, countEligible(pool, row.prize)));
    },
    findPrize: async (eventId, prizeId) => {
      const [[row], pool] = await Promise.all([
        selectPrizes().where(inEvent(eventId, prizeId)),
        poolGuests(eventId)
      ]);
      return row ? toPrize(row, countEligible(pool, row.prize)) : null;
    },
    createPrize: async (eventId, prize) => {
      const id = crypto.randomUUID();
      await db.insert(prizes).values({ ...prize, id, eventId, createdAt: new Date() });
      return id;
    },
    updatePrize: async (eventId, prizeId, prize) => {
      const row = await selectPrizes().where(inEvent(eventId, prizeId)).get();
      if (!row) return "NOT_FOUND";
      if (prize.quantity < row.won) return "QUANTITY_BELOW_WON";
      await db
        .update(prizes)
        .set({ name: prize.name, quantity: prize.quantity, pool: prize.pool, department: prize.department })
        .where(inEvent(eventId, prizeId));
      return "OK";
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

    setPrizePhoto: async (eventId, prizeId, photoId) => {
      const prize = await db.select({ previous: prizes.photoId }).from(prizes).where(inEvent(eventId, prizeId)).get();
      if (!prize) return false;
      await db.update(prizes).set({ photoId }).where(inEvent(eventId, prizeId));
      return prize;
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
            drawnAt: drawWinners.drawnAt,
            claimedAt: drawWinners.claimedAt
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
        winners: winners.map((row) => ({
          ...row,
          drawnAt: row.drawnAt.toISOString(),
          claimedAt: row.claimedAt?.toISOString() ?? null
        })),
        audit: audit.map(({ eventId: _event, createdAt, ...entry }) => ({
          ...entry,
          createdAt: createdAt.toISOString()
        }))
      };
    },
    setClaimed: async (eventId, winnerId, claimed, actor) => {
      const winner = await db
        .select({ name: guests.name, prizeName: prizes.name })
        .from(drawWinners)
        .innerJoin(guests, eq(guests.id, drawWinners.guestId))
        .innerJoin(prizes, eq(prizes.id, drawWinners.prizeId))
        .where(and(eq(drawWinners.eventId, eventId), eq(drawWinners.id, winnerId), eq(drawWinners.status, "WON")))
        .get();
      if (!winner) return false;
      const now = new Date();
      await db.batch([
        db
          .update(drawWinners)
          .set({ claimedAt: claimed ? now : null })
          .where(and(eq(drawWinners.eventId, eventId), eq(drawWinners.id, winnerId))),
        db.insert(auditLogs).values({
          id: crypto.randomUUID(),
          eventId,
          action: claimed ? "CLAIM" : "UNCLAIM",
          actor,
          detail: { prizeName: winner.prizeName, names: [winner.name] },
          createdAt: now
        })
      ]);
      return true;
    },
    winsOf: async (eventId, guestId) => {
      const rows = await db
        .select({
          id: drawWinners.id,
          prizeName: prizes.name,
          photoId: prizes.photoId,
          claimedAt: drawWinners.claimedAt
        })
        .from(drawWinners)
        .innerJoin(prizes, eq(prizes.id, drawWinners.prizeId))
        .where(
          and(
            eq(drawWinners.eventId, eventId),
            eq(drawWinners.guestId, guestId),
            eq(drawWinners.status, "WON")
          )
        );
      return rows.map((row) => ({ ...row, claimedAt: row.claimedAt?.toISOString() ?? null }));
    }
  };
}

function countEligible(
  pool: { checkedInAt: Date | null; department: string | null }[],
  prize: Pick<typeof prizes.$inferSelect, "pool" | "department">
): number {
  let total = 0;
  for (const guest of pool) {
    if (prize.pool !== "ALL" && guest.checkedInAt === null) continue;
    if (prize.pool === "DEPARTMENT" && guest.department !== prize.department) continue;
    total += 1;
  }
  return total;
}

function toPrize({ prize, won }: { prize: typeof prizes.$inferSelect; won: number }, eligibleCount: number): Prize {
  return {
    id: prize.id,
    name: prize.name,
    quantity: prize.quantity,
    remaining: prize.quantity - won,
    eligibleCount,
    pool: prize.pool,
    department: prize.department,
    photoId: prize.photoId
  };
}
