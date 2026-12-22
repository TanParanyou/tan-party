import type { DrawResult, Prize, RedrawInput, RunDrawInput } from "@tan-party/contracts";
import { freeSlots, pickRandom } from "../../domain/draw.js";
import { ConflictError, NotFoundError } from "../../domain/errors/domain-error.js";
import type { EventRoomPort } from "../ports/event-room.port.js";
import type { ActiveWinner, DrawRepository } from "../ports/repositories.js";
import { randomInt } from "../utils/crypto.js";

export class RunDrawUseCase {
  constructor(
    private readonly draws: DrawRepository,
    private readonly room: EventRoomPort
  ) {}

  async draw(eventId: string, input: RunDrawInput, actor: string): Promise<DrawResult> {
    const prize = await this.requirePrize(eventId, input.prizeId);
    const slots = freeSlots(prize.quantity, await this.draws.usedSlots(eventId, prize.id));
    if (slots.length === 0) {
      throw new ConflictError("รางวัลนี้แจกครบแล้ว", "Every unit of this prize is taken", "PRIZE_EXHAUSTED");
    }
    const result = await this.pick(eventId, prize, slots.slice(0, input.count), input.animation, actor);
    if (!result) throw noCandidates();
    return result;
  }

  /** Forfeits one winner and draws a replacement for that same unit. */
  async redraw(
    eventId: string,
    winnerId: string,
    input: RedrawInput,
    actor: string
  ): Promise<DrawResult | null> {
    const winner = await this.draws.findWinner(eventId, winnerId);
    if (!winner || winner.status !== "WON") {
      throw new NotFoundError("ไม่พบผู้โชคดีรายนี้ หรือสละสิทธิ์ไปแล้ว", "Winner not found or already forfeited");
    }
    const prize = await this.requirePrize(eventId, winner.prizeId);
    return this.pick(eventId, prize, [winner.slot], input.animation, actor, { winner, reason: input.reason });
  }

  private async requirePrize(eventId: string, prizeId: string): Promise<Prize> {
    const prize = await this.draws.findPrize(eventId, prizeId);
    if (!prize) throw new NotFoundError("ไม่พบรางวัลนี้", "Prize not found");
    return prize;
  }

  /** Null only for a redraw with nobody left: the forfeit is still recorded. */
  private async pick(
    eventId: string,
    prize: Prize,
    slots: number[],
    animation: DrawResult["animation"],
    actor: string,
    forfeit?: { winner: ActiveWinner; reason: RedrawInput["reason"] }
  ): Promise<DrawResult | null> {
    const candidates = await this.draws.eligible(eventId, prize);
    const picked = pickRandom(candidates, slots.length, randomInt);
    if (picked.length === 0 && !forfeit) return null;

    const winners = picked.map(({ id: guestId, ...guest }, i) => ({
      ...guest,
      id: crypto.randomUUID(),
      guestId,
      slot: slots[i] ?? 0
    }));
    const committed = await this.draws.commit({
      eventId,
      prizeId: prize.id,
      winners,
      ...(forfeit ? { forfeitWinnerId: forfeit.winner.id } : {}),
      audits: [
        ...(forfeit
          ? [
              {
                action: "FORFEIT" as const,
                actor,
                detail: { prizeName: prize.name, names: [forfeit.winner.name], reason: forfeit.reason }
              }
            ]
          : []),
        ...(winners.length > 0
          ? [
              {
                action: "DRAW" as const,
                actor,
                detail: { prizeName: prize.name, names: winners.map((w) => w.name) }
              }
            ]
          : [])
      ]
    });
    if (!committed) {
      throw new ConflictError(
        "มีการจับรางวัลพร้อมกันจากอีกเครื่อง กรุณากดใหม่",
        "Another draw ran at the same time. Please try again.",
        "DRAW_CONFLICT"
      );
    }
    if (winners.length === 0) return null;

    const result: DrawResult = {
      id: crypto.randomUUID(),
      prizeId: prize.id,
      prizeName: prize.name,
      animation,
      photoId: prize.photoId,
      winners: winners.map(({ slot: _slot, ...winner }) => winner)
    };
    await this.room.publishDraw(eventId, result);
    return result;
  }
}

function noCandidates(): ConflictError {
  return new ConflictError(
    "ไม่มีผู้มีสิทธิ์เหลือสำหรับรางวัลนี้",
    "Nobody eligible is left for this prize",
    "NO_CANDIDATES"
  );
}
