"use client";

import type { GameView } from "@tan-party/contracts";
import { Bars } from "@/components/live/Bars";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useCountdown } from "./useCountdown";

const BINGO_NUMBERS = Array.from({ length: 75 }, (_, i) => i + 1);

export function GameStage({ game }: { game: GameView }) {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col items-center gap-[1.5cqw] px-[5cqw] py-[3cqw] text-center">
      <p className="shrink-0 font-display text-[2.6cqw] leading-none text-ribbon">{t.game[game.kind]}</p>
      {game.kind === "race" ? <Race game={game} /> : null}
      {game.kind === "quiz" ? <Quiz game={game} /> : null}
      {game.kind === "poll" ? <Poll game={game} /> : null}
      {game.kind === "bingo" ? <Bingo game={game} /> : null}
    </div>
  );
}

function Countdown({ endsAt }: { endsAt: number }) {
  const left = useCountdown(endsAt);
  return <p className="font-display text-[6cqw] leading-none tabular-nums">{left}</p>;
}

function Race({ game }: { game: Extract<GameView, { kind: "race" }> }) {
  const { t } = useI18n();
  return (
    <>
      {game.phase === "open" ? (
        <Countdown endsAt={game.endsAt} />
      ) : (
        <h2 className="text-[4cqw] font-bold">{t.game.timeUp}</h2>
      )}
      <div className="w-full text-left text-[2.2cqw]">
        {game.leaders.length > 0 ? (
          <Bars rows={game.leaders} />
        ) : (
          <p className="text-center">{t.game.shakeNow}</p>
        )}
      </div>
    </>
  );
}

function Quiz({ game }: { game: Extract<GameView, { kind: "quiz" }> }) {
  const { t } = useI18n();
  if (game.phase === "board") {
    return (
      <>
        <h2 className="text-[3.6cqw] font-bold">{t.game.leaderboard}</h2>
        <div className="w-full text-left text-[2.1cqw]">
          <Bars rows={game.leaders} />
        </div>
      </>
    );
  }
  return (
    <>
      <h2 className="line-clamp-3 text-[3.8cqw] leading-[1.35] font-bold">{game.question}</h2>
      {game.phase === "open" ? (
        <>
          <Countdown endsAt={game.endsAt} />
          <ol className="grid w-full grid-cols-2 gap-[1.2cqw] text-[2.6cqw]">
            {game.options.map((option, i) => (
              <li key={i} className="rounded-[1.4cqw] bg-paper px-[2cqw] py-[1cqw] font-bold text-carbon">
                {option}
              </li>
            ))}
          </ol>
          <p role="status" className="text-[2cqw] font-bold">
            {fill(t.game.answered, { n: game.answered })}
          </p>
        </>
      ) : (
        <div className="w-full text-left text-[2.6cqw]">
          <Bars
            rows={game.options.map((name, i) => ({ name, score: game.counts?.[i] ?? 0 }))}
            correct={game.correct}
          />
        </div>
      )}
    </>
  );
}

function Poll({ game }: { game: Extract<GameView, { kind: "poll" }> }) {
  return (
    <>
      <h2 className="line-clamp-3 text-[3.8cqw] leading-[1.35] font-bold">{game.question}</h2>
      <div className="w-full text-left text-[2.6cqw]">
        <Bars rows={game.options.map((name, i) => ({ name, score: game.counts[i] ?? 0 }))} />
      </div>
    </>
  );
}

function Bingo({ game }: { game: Extract<GameView, { kind: "bingo" }> }) {
  const { t } = useI18n();
  const last = game.drawn.at(-1);
  return (
    <>
      <p className="font-display text-[10cqw] leading-none tabular-nums">{last ?? "-"}</p>
      <ol className="grid w-full grid-cols-[repeat(15,minmax(0,1fr))] gap-[0.3cqw] text-[1.6cqw] font-bold">
        {BINGO_NUMBERS.map((n) => (
          <li
            key={n}
            className={cn(
              "rounded-[0.4cqw] py-[0.3cqw] tabular-nums",
              game.drawn.includes(n) ? "bg-accent text-carbon" : "bg-stage-surface opacity-50"
            )}
          >
            {n}
          </li>
        ))}
      </ol>
      <p role="status" className="line-clamp-2 text-[2.4cqw] font-bold">
        {game.winners.length > 0 ? fill(t.game.bingoWinners, { names: game.winners.join(", ") }) : ""}
      </p>
    </>
  );
}
