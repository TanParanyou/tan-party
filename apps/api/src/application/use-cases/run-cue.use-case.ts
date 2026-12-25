import type { Cue } from "@tan-party/contracts";
import { NotFoundError } from "../../domain/errors/domain-error.js";
import type { EventRoomPort } from "../ports/event-room.port.js";
import type { LiveRepository } from "../ports/live.js";
import type { DrawRepository } from "../ports/repositories.js";
import type { RevealVoteUseCase } from "./reveal-vote.use-case.js";

/** Starts one step of the run of show. A prize step only sets the stage: the MC still presses draw. */
export class RunCueUseCase {
  constructor(
    private readonly live: LiveRepository,
    private readonly draws: DrawRepository,
    private readonly votes: RevealVoteUseCase,
    private readonly room: EventRoomPort
  ) {}

  async execute(eventId: string, cueId: string): Promise<Cue> {
    const cue = (await this.live.listCues(eventId)).find((one) => one.id === cueId);
    if (!cue) throw gone();
    const { action } = cue;
    // A game that is still open must not stay on the phones behind the next step
    if (action.type !== "game") await this.endGame(eventId);

    if (action.type === "scene") {
      await this.room.patchState(eventId, { scene: action.scene, cueId });
    } else if (action.type === "prize") {
      const prize = await this.draws.findPrize(eventId, action.prizeId);
      if (!prize) throw gone();
      const { id, name, photoId } = prize;
      await this.room.patchState(eventId, {
        scene: "draw",
        prize: { id, name, photoId, animation: "SLOT" },
        draw: null,
        cueId
      });
    } else if (action.type === "vote") {
      await this.votes.show(eventId, action.categoryId);
      await this.room.patchState(eventId, { cueId });
    } else {
      const { command } = action;
      const question =
        command.action === "start_quiz"
          ? (await this.live.listQuestions(eventId)).find((one) => one.id === command.questionId)
          : undefined;
      if (command.action === "start_quiz" && !question) throw gone();
      await this.endGame(eventId);
      await this.room.game(eventId, command, question);
      await this.room.patchState(eventId, { cueId });
    }
    await this.room.log(eventId, { kind: "cue", text: cue.title });
    return cue;
  }

  /** Keeps the final standings of the game that leaves the screens. */
  private async endGame(eventId: string): Promise<void> {
    const ended = await this.room.game(eventId, { action: "end" });
    if (ended) await this.live.saveResult(eventId, ended);
  }
}

const gone = () =>
  new NotFoundError("สิ่งที่ขั้นตอนนี้ใช้ถูกลบไปแล้ว", "What this step uses has been deleted");
