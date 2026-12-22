import {
  bingoCard,
  hasBingo,
  type ClientMessage,
  type GameCommand,
  type GameView,
  type PlayerView,
  type QuizQuestion
} from "@tan-party/contracts";
import type { RoomPlayer } from "../../application/ports/event-room.port.js";
import { countChoices, quizPoints, raceBoard, ranked, type Racer } from "../../application/game-rules.js";
import { randomInt } from "../../application/utils/crypto.js";

const PUSH_MS = 500;
const MIN_BATCH_GAP_MS = 200;
const BINGO_NUMBERS = 75;

/** Kept on each guest socket, so it survives hibernation without a storage write per shake. */
export interface Attachment {
  player: RoomPlayer;
  gameId?: string;
  score?: number;
  shakenAt?: number;
  reactedAt?: number;
}

interface Answer {
  option: number;
  at: number;
}
interface Total {
  name: string;
  score: number;
  /** The last question this guest answered, and whether it was right. */
  gameId: string;
  correct: boolean;
}
interface Secret {
  correct: number;
  startedAt: number;
  totalMs: number;
}

export interface GameRoom {
  load(): Promise<GameView | null>;
  /** Saves the game; a new game also moves the stage to it. */
  save(game: GameView | null, show?: boolean): Promise<void>;
  /** Phase changes go to every screen; live counters only to the team's. */
  push(everyone: boolean): Promise<void>;
}

type PlayerMessage = Extract<ClientMessage, { type: "shake_batch" | "answer" | "bingo_claim" }>;

export class RoomGames {
  private pushedAt = 0;

  constructor(
    private readonly ctx: DurableObjectState,
    private readonly room: GameRoom
  ) {}

  async command(command: GameCommand, question?: QuizQuestion): Promise<GameView | null> {
    const game = await this.room.load();
    const now = Date.now();
    const id = crypto.randomUUID();
    switch (command.action) {
      case "start_race":
        return this.start(
          { kind: "race", id, mode: command.mode, phase: "open", endsAt: now + command.seconds * 1000, players: 0, leaders: [] }
        );
      case "start_quiz": {
        if (!question) return game;
        const totalMs = question.seconds * 1000;
        await this.ctx.storage.put<Secret>("game:secret", { correct: question.correct, startedAt: now, totalMs });
        return this.start({
          kind: "quiz",
          id,
          question: question.question,
          options: question.options,
          phase: "open",
          endsAt: now + totalMs,
          answered: 0,
          correct: null,
          counts: null,
          leaders: []
        });
      }
      case "start_bingo":
        return this.start({ kind: "bingo", id, phase: "open", drawn: [], winners: [] });
      case "start_poll":
        return this.start({
          kind: "poll",
          id,
          question: command.question,
          options: command.options,
          phase: "open",
          counts: command.options.map(() => 0)
        });
      case "close":
        return game ? this.close(game) : null;
      case "board":
        if (game?.kind !== "quiz" || game.phase !== "reveal") return game;
        return this.publish({ ...game, phase: "board" });
      case "draw_number": {
        if (game?.kind !== "bingo") return game;
        const left = Array.from({ length: BINGO_NUMBERS }, (_, i) => i + 1).filter((n) => !game.drawn.includes(n));
        const next = left[randomInt(Math.max(1, left.length))];
        return next === undefined ? game : this.publish({ ...game, drawn: [...game.drawn, next] });
      }
      case "end":
        await this.ctx.storage.deleteAlarm();
        await this.room.save(null);
        await this.room.push(true);
        return game;
      case "reset_scores":
        await this.clear("total:");
        return game;
    }
  }

  async play(ws: WebSocket, message: PlayerMessage): Promise<void> {
    const attachment: Attachment | null = ws.deserializeAttachment();
    const game = await this.room.load();
    if (!attachment || !game || game.id !== message.gameId) return;
    const { player } = attachment;
    const now = Date.now();

    if (message.type === "shake_batch") {
      if (game.kind !== "race" || game.phase !== "open" || now > game.endsAt) return;
      // Phones batch every 250 ms; faster than that is not a person shaking
      if (now - (attachment.shakenAt ?? 0) < MIN_BATCH_GAP_MS) return;
      const score = (attachment.gameId === game.id ? (attachment.score ?? 0) : 0) + message.count;
      ws.serializeAttachment({ ...attachment, gameId: game.id, score, shakenAt: now });
      return this.throttledPush();
    }

    if (message.type === "bingo_claim") {
      if (game.kind !== "bingo" || (await this.ctx.storage.get(`win:${game.id}:${player.id}`))) return;
      if (!hasBingo(bingoCard(game.id + player.id), game.drawn)) return;
      await this.ctx.storage.put(`win:${game.id}:${player.id}`, true);
      await this.room.save({ ...game, winners: [...game.winners, player.name] });
      await this.room.push(true);
      return this.tell(ws);
    }

    if ((game.kind !== "quiz" && game.kind !== "poll") || game.phase !== "open") return;
    if (game.kind === "quiz" && now > game.endsAt) return;
    if (message.option >= game.options.length) return;
    const key = `ans:${game.id}:${player.id}`;
    // The first answer counts
    if (await this.ctx.storage.get(key)) return;
    await this.ctx.storage.put<Answer>(key, { option: message.option, at: now });
    // Read again: other answers may have landed while this one was being written
    const latest = await this.room.load();
    if (latest?.id !== game.id) return;
    if (latest.kind === "quiz") await this.room.save({ ...latest, answered: latest.answered + 1 });
    else if (latest.kind === "poll") {
      await this.room.save({
        ...latest,
        counts: latest.counts.map((count, i) => count + (i === message.option ? 1 : 0))
      });
    }
    if (!(await this.ctx.storage.get("name:" + player.id))) await this.ctx.storage.put("name:" + player.id, player.name);
    await this.tell(ws);
    await this.throttledPush();
  }

  /** Sends one phone its own side of the game. */
  async tell(ws: WebSocket): Promise<void> {
    const attachment: Attachment | null = ws.deserializeAttachment();
    const game = await this.room.load();
    if (!attachment || !game) return;
    const { id } = attachment.player;
    const [answer, total, won] = await Promise.all([
      this.ctx.storage.get<Answer>(`ans:${game.id}:${id}`),
      this.ctx.storage.get<Total>(`total:${id}`),
      this.ctx.storage.get<boolean>(`win:${game.id}:${id}`)
    ]);
    const player: PlayerView = {
      gameId: game.id,
      choice: answer?.option ?? null,
      score:
        game.kind === "race" ? (attachment.gameId === game.id ? (attachment.score ?? 0) : 0) : (total?.score ?? 0),
      correct: total?.gameId === game.id ? total.correct : null,
      bingo: Boolean(won)
    };
    try {
      ws.send(JSON.stringify({ type: "player", player }));
    } catch {
      // Closing socket
    }
  }

  /** Time is up, or a held-back counter is due. */
  async alarm(): Promise<void> {
    const game = await this.room.load();
    if (!game) return;
    const timed = (game.kind === "race" || game.kind === "quiz") && game.phase === "open";
    if (timed && Date.now() >= game.endsAt) {
      await this.close(game);
      return;
    }
    await this.flush();
    if (timed) await this.ctx.storage.setAlarm(game.endsAt);
  }

  private async start(game: GameView): Promise<GameView> {
    await this.clear("ans:");
    await this.ctx.storage.deleteAlarm();
    if (game.kind === "race" || game.kind === "quiz") await this.ctx.storage.setAlarm(game.endsAt);
    await this.room.save(game, true);
    await this.room.push(true);
    for (const ws of this.ctx.getWebSockets("GUEST")) await this.tell(ws);
    return game;
  }

  private async close(game: GameView): Promise<GameView> {
    if (game.kind === "bingo" || game.phase !== "open") return game;
    await this.ctx.storage.deleteAlarm();
    let closed: GameView;
    if (game.kind === "race") closed = { ...this.standings(game), phase: "ended" };
    else if (game.kind === "poll") closed = { ...game, phase: "closed" };
    else closed = await this.score(game);
    await this.publish(closed);
    for (const ws of this.ctx.getWebSockets("GUEST")) await this.tell(ws);
    return closed;
  }

  private async score(game: Extract<GameView, { kind: "quiz" }>): Promise<GameView> {
    const secret = await this.ctx.storage.get<Secret>("game:secret");
    if (!secret) return game;
    const prefix = `ans:${game.id}:`;
    const answers = await this.ctx.storage.list<Answer>({ prefix });
    for (const [key, answer] of answers) {
      const guestId = key.slice(prefix.length);
      const right = answer.option === secret.correct;
      const before = await this.ctx.storage.get<Total>(`total:${guestId}`);
      const name = (await this.ctx.storage.get<string>(`name:${guestId}`)) ?? "?";
      await this.ctx.storage.put<Total>(`total:${guestId}`, {
        name,
        score: (before?.score ?? 0) + quizPoints(right, answer.at - secret.startedAt, secret.totalMs),
        gameId: game.id,
        correct: right
      });
    }
    const totals = await this.ctx.storage.list<Total>({ prefix: "total:" });
    return {
      ...game,
      phase: "reveal",
      correct: secret.correct,
      counts: countChoices([...answers.values()].map((a) => a.option), game.options.length),
      leaders: ranked([...totals.values()].map(({ name, score }) => ({ name, score })))
    };
  }

  private standings(game: Extract<GameView, { kind: "race" }>): Extract<GameView, { kind: "race" }> {
    const racers: Racer[] = this.ctx.getWebSockets("GUEST").flatMap((ws) => {
      const attachment: Attachment | null = ws.deserializeAttachment();
      return attachment?.gameId === game.id ? [{ ...attachment.player, score: attachment.score ?? 0 }] : [];
    });
    return { ...game, players: racers.length, leaders: raceBoard(racers, game.mode) };
  }

  private async publish(game: GameView): Promise<GameView> {
    await this.room.save(game);
    await this.room.push(true);
    return game;
  }

  /** At most two counter updates a second, with the last one never dropped. */
  private async throttledPush(): Promise<void> {
    if (Date.now() - this.pushedAt >= PUSH_MS) return this.flush();
    const due = Date.now() + PUSH_MS;
    const alarm = await this.ctx.storage.getAlarm();
    if (alarm === null || alarm > due) await this.ctx.storage.setAlarm(due);
  }

  private async flush(): Promise<void> {
    this.pushedAt = Date.now();
    const game = await this.room.load();
    if (game?.kind === "race" && game.phase === "open") await this.room.save(this.standings(game));
    await this.room.push(false);
  }

  private async clear(prefix: string): Promise<void> {
    const keys = [...(await this.ctx.storage.list({ prefix })).keys()];
    // Storage deletes at most 128 keys per call
    for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
  }
}
