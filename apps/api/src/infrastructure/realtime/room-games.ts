import {
  bingoCard,
  GET_READY_MS,
  hasBingo,
  type ClientMessage,
  type GameCommand,
  type GameView,
  type PlayerView,
  type QuizQuestion
} from "@tan-party/contracts";
import type { PointAward, RoomPlayer } from "../../application/ports/event-room.port.js";
import {
  countChoices,
  mergeRacers,
  POINTS,
  quizPartyPoints,
  quizPoints,
  raceBoard,
  racePoints,
  ranked,
  type Racer
} from "../../application/game-rules.js";
import { randomInt } from "../../application/utils/crypto.js";

const PUSH_MS = 500;
const MIN_BATCH_GAP_MS = 200;
const BINGO_NUMBERS = 75;
/** A poll has no clock, so simulated guests answer it over this long. */
const BOT_POLL_MS = 8_000;
const RACE = "race:";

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
  award(awards: PointAward[]): Promise<void>;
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
    const startsAt = now + GET_READY_MS;
    const id = crypto.randomUUID();
    switch (command.action) {
      case "start_race":
        return this.start({
          kind: "race",
          id,
          mode: command.mode,
          phase: "open",
          startsAt,
          endsAt: startsAt + command.seconds * 1000,
          players: 0,
          leaders: []
        });
      case "start_quiz": {
        if (!question) return game;
        const totalMs = question.seconds * 1000;
        await this.ctx.storage.put<Secret>("game:secret", { correct: question.correct, startedAt: startsAt, totalMs });
        return this.start({
          kind: "quiz",
          id,
          question: question.question,
          options: question.options,
          phase: "open",
          startsAt,
          endsAt: startsAt + totalMs,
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
        return next === undefined ? game : this.publish(await this.botBingo({ ...game, drawn: [...game.drawn, next] }));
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
      if (game.kind !== "race" || game.phase !== "open" || now < game.startsAt || now > game.endsAt) return;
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
      await this.room.award([{ player, points: POINTS.bingo, key: game.id }]);
      return this.tell(ws);
    }

    if ((game.kind !== "quiz" && game.kind !== "poll") || game.phase !== "open") return;
    if (game.kind === "quiz" && (now < game.startsAt || now > game.endsAt)) return;
    if (message.option >= game.options.length) return;
    if (!(await this.answer(game, player, { option: message.option, at: now }))) return;
    await this.tell(ws);
    await this.throttledPush();
  }

  /** A phone that drops out leaves its race score behind for when it comes back. */
  async leave(ws: WebSocket): Promise<void> {
    const attachment: Attachment | null = ws.deserializeAttachment();
    const game = await this.room.load();
    if (!attachment?.score || game?.kind !== "race" || game.phase !== "open" || attachment.gameId !== game.id) return;
    // Cleared first: the closing socket may still be listed, and must not count twice
    ws.serializeAttachment({ ...attachment, score: 0 });
    const key = RACE + attachment.player.id;
    const before = (await this.ctx.storage.get<Racer>(key))?.score ?? 0;
    await this.ctx.storage.put<Racer>(key, { ...attachment.player, score: before + attachment.score });
  }

  /** False when this guest already answered, or the game moved on. The first answer counts. */
  private async answer(game: GameView, player: RoomPlayer, answer: Answer): Promise<boolean> {
    const key = `ans:${game.id}:${player.id}`;
    if (await this.ctx.storage.get(key)) return false;
    await this.ctx.storage.put<Answer>(key, answer);
    // Read again: other answers may have landed while this one was being written
    const latest = await this.room.load();
    if (latest?.id !== game.id) return false;
    if (latest.kind === "quiz") await this.room.save({ ...latest, answered: latest.answered + 1 });
    else if (latest.kind === "poll") {
      await this.room.save({
        ...latest,
        counts: latest.counts.map((count, i) => count + (i === answer.option ? 1 : 0))
      });
    }
    if (!(await this.ctx.storage.get(`who:${player.id}`))) await this.ctx.storage.put(`who:${player.id}`, player);
    return true;
  }

  /** Sends one phone its own side of the game. */
  async tell(ws: WebSocket, known?: Racer[]): Promise<void> {
    const attachment: Attachment | null = ws.deserializeAttachment();
    const game = await this.room.load();
    if (!attachment || !game) return;
    const { id } = attachment.player;
    const [answer, total, won, racers] = await Promise.all([
      this.ctx.storage.get<Answer>(`ans:${game.id}:${id}`),
      this.ctx.storage.get<Total>(`total:${id}`),
      this.ctx.storage.get<boolean>(`win:${game.id}:${id}`),
      game.kind === "race" ? (known ?? this.racers(game)) : []
    ]);
    const player: PlayerView = {
      gameId: game.id,
      choice: answer?.option ?? null,
      score: game.kind === "race" ? (racers.find((racer) => racer.id === id)?.score ?? 0) : (total?.score ?? 0),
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
    const botsBusy = await this.botsPlay(game);
    await this.flush();
    if (botsBusy) await this.ctx.storage.setAlarm(Date.now() + PUSH_MS);
    else if (timed) await this.ctx.storage.setAlarm(game.endsAt);
  }

  /** Lets simulated guests act. True while they still have something to do. */
  private async botsPlay(game: GameView): Promise<boolean> {
    const bots = await this.bots();
    if (bots.length === 0 || game.kind === "bingo" || game.phase !== "open") return false;
    // Their race score follows from the clock alone, see racers()
    if (game.kind === "race") return true;
    let waiting = false;
    for (const [i, bot] of bots.entries()) {
      const share = (i + 1) / (bots.length + 1);
      const at =
        game.kind === "quiz"
          ? game.startsAt + share * (game.endsAt - game.startsAt)
          : ((await this.ctx.storage.get<number>("botsFrom")) ?? 0) + share * BOT_POLL_MS;
      if (at > Date.now()) waiting = true;
      else await this.answer(game, bot, { option: randomInt(game.options.length), at });
    }
    return waiting;
  }

  private async botBingo(game: Extract<GameView, { kind: "bingo" }>): Promise<GameView> {
    const winners = (await this.bots())
      .filter((bot) => !game.winners.includes(bot.name) && hasBingo(bingoCard(game.id + bot.id), game.drawn))
      .map((bot) => bot.name);
    return { ...game, winners: [...game.winners, ...winners] };
  }

  private async bots(): Promise<RoomPlayer[]> {
    return (await this.ctx.storage.get<RoomPlayer[]>("bots")) ?? [];
  }

  private async start(game: GameView): Promise<GameView> {
    await Promise.all([this.clear("ans:"), this.clear(RACE)]);
    await this.ctx.storage.deleteAlarm();
    if ((await this.bots()).length > 0) {
      await this.ctx.storage.put("botsFrom", Date.now());
      await this.ctx.storage.setAlarm(Date.now() + PUSH_MS);
    } else if (game.kind === "race" || game.kind === "quiz") await this.ctx.storage.setAlarm(game.endsAt);
    await this.room.save(game, true);
    await this.room.push(true);
    for (const ws of this.ctx.getWebSockets("GUEST")) await this.tell(ws, []);
    return game;
  }

  private async close(game: GameView): Promise<GameView> {
    if (game.kind === "bingo" || game.phase !== "open") return game;
    await this.ctx.storage.deleteAlarm();
    let closed: GameView;
    let awards: PointAward[];
    let racers: Racer[] = [];
    if (game.kind === "race") {
      racers = await this.racers(game);
      const points = racePoints(racers);
      closed = { ...game, players: racers.length, leaders: raceBoard(racers, game.mode), phase: "ended" };
      awards = racers.map((racer) => ({ player: toPlayer(racer), points: points.get(racer.id) ?? 0, key: game.id }));
    } else if (game.kind === "poll") {
      closed = { ...game, phase: "closed" };
      const answers = await this.ctx.storage.list<Answer>({ prefix: `ans:${game.id}:` });
      awards = await this.awardsFor(game.id, [...answers.keys()], () => POINTS.answeredPoll);
    } else ({ closed, awards } = await this.score(game));
    await this.publish(closed);
    await this.room.award(awards);
    for (const ws of this.ctx.getWebSockets("GUEST")) await this.tell(ws, racers);
    return closed;
  }

  /** Turns answer keys into awards for the people behind them. */
  private async awardsFor(gameId: string, keys: string[], points: (guestId: string) => number): Promise<PointAward[]> {
    const people = await this.ctx.storage.list<RoomPlayer>({ prefix: "who:" });
    return keys.flatMap((key) => {
      const guestId = key.slice(`ans:${gameId}:`.length);
      const player = people.get(`who:${guestId}`);
      return player ? [{ player, points: points(guestId), key: gameId }] : [];
    });
  }

  private async score(
    game: Extract<GameView, { kind: "quiz" }>
  ): Promise<{ closed: GameView; awards: PointAward[] }> {
    const secret = await this.ctx.storage.get<Secret>("game:secret");
    if (!secret) return { closed: game, awards: [] };
    const earned = new Map<string, number>();
    const prefix = `ans:${game.id}:`;
    const answers = await this.ctx.storage.list<Answer>({ prefix });
    for (const [key, answer] of answers) {
      const guestId = key.slice(prefix.length);
      const right = answer.option === secret.correct;
      const before = await this.ctx.storage.get<Total>(`total:${guestId}`);
      const name = (await this.ctx.storage.get<RoomPlayer>(`who:${guestId}`))?.name ?? "?";
      const points = quizPoints(right, answer.at - secret.startedAt, secret.totalMs);
      earned.set(guestId, points);
      await this.ctx.storage.put<Total>(`total:${guestId}`, {
        name,
        score: (before?.score ?? 0) + points,
        gameId: game.id,
        correct: right
      });
    }
    const totals = await this.ctx.storage.list<Total>({ prefix: "total:" });
    return {
      closed: {
        ...game,
        phase: "reveal",
        correct: secret.correct,
        counts: countChoices([...answers.values()].map((a) => a.option), game.options.length),
        leaders: ranked([...totals.values()].map(({ name, score }) => ({ name, score })))
      },
      awards: await this.awardsFor(game.id, [...answers.keys()], (id) => quizPartyPoints(earned.get(id) ?? 0))
    };
  }

  /** Connected phones, phones that dropped out, and simulated guests. */
  private async racers(game: Extract<GameView, { kind: "race" }>): Promise<Racer[]> {
    const left = await this.ctx.storage.list<Racer>({ prefix: RACE });
    const seconds = Math.max(0, Math.min(Date.now(), game.endsAt) - game.startsAt) / 1000;
    const bots = (await this.bots()).map((bot, i) => ({ ...bot, score: Math.floor(seconds * (2 + ((i * 7) % 11) / 3)) }));
    const connected = this.ctx.getWebSockets("GUEST").flatMap((ws) => {
      const attachment: Attachment | null = ws.deserializeAttachment();
      return attachment?.gameId === game.id ? [{ ...attachment.player, score: attachment.score ?? 0 }] : [];
    });
    return mergeRacers([...left.values(), ...connected, ...bots]);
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
    if (game?.kind === "race" && game.phase === "open") {
      const racers = await this.racers(game);
      await this.room.save({ ...game, players: racers.length, leaders: raceBoard(racers, game.mode) });
    }
    await this.room.push(false);
  }

  private async clear(prefix: string): Promise<void> {
    const keys = [...(await this.ctx.storage.list({ prefix })).keys()];
    // Storage deletes at most 128 keys per call
    for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
  }
}

const toPlayer = ({ id, name, table, department }: Racer): RoomPlayer => ({ id, name, table, department });
