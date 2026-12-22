import type { StageVote, Tally, VoteCategory } from "@tan-party/contracts";
import { ConflictError, NotFoundError } from "../../domain/errors/domain-error.js";
import { podiumSteps } from "../../domain/podium.js";
import type { ContestRepository } from "../ports/contest.js";
import type { EventRoomPort } from "../ports/event-room.port.js";

export class RevealVoteUseCase {
  constructor(
    private readonly contest: ContestRepository,
    private readonly room: EventRoomPort
  ) {}

  /** Announces the next place. `step` is the one the MC saw on the button. */
  async reveal(eventId: string, categoryId: string, step: number): Promise<StageVote> {
    const category = await this.requireCategory(eventId, categoryId);
    if (category.status !== "CLOSED") {
      throw new ConflictError("ปิดโหวตก่อนประกาศผล", "Close voting before the reveal", "VOTE_OPEN");
    }
    const steps = podiumSteps(await this.contest.scores(eventId, categoryId));
    if (steps.length === 0) {
      throw new ConflictError("หมวดนี้ยังไม่มีคะแนนโหวต", "This category has no votes", "NO_VOTES");
    }
    // A repeated tap for a place already on stage changes nothing
    if (step <= steps.length) await this.contest.advanceReveal(eventId, categoryId, step);
    return this.show(eventId, categoryId);
  }

  /** Puts the category on stage with only the places announced so far. */
  async show(eventId: string, categoryId: string): Promise<StageVote> {
    const category = await this.requireCategory(eventId, categoryId);
    const steps =
      category.revealStep > 0 ? podiumSteps(await this.contest.scores(eventId, categoryId)) : [];
    const vote: StageVote = {
      categoryId,
      name: category.name,
      status: category.status,
      blind: category.blind,
      podium: steps
        .slice(0, category.revealStep)
        .flat()
        .map(({ rank, name, photoId, votes }) => ({ rank, name, photoId, votes })),
      isFinal: steps.length > 0 && category.revealStep >= steps.length
    };
    await this.room.publishVote(eventId, vote);
    return vote;
  }

  async tally(eventId: string, categoryId: string): Promise<Tally> {
    const category = await this.requireCategory(eventId, categoryId);
    const voters = await this.contest.countVoters(eventId, categoryId);
    if (category.blind) return { voters, scores: null };
    const scores = await this.contest.scores(eventId, categoryId);
    return { voters, scores: scores.map(({ id, votes }) => ({ entryId: id, votes })) };
  }

  private async requireCategory(eventId: string, categoryId: string): Promise<VoteCategory> {
    const category = await this.contest.findCategory(eventId, categoryId);
    if (!category) throw new NotFoundError("ไม่พบหมวดนี้", "Category not found");
    return category;
  }
}
