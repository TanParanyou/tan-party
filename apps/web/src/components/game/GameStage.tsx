"use client";

import type { GameView } from "@tan-party/contracts";
import { Bars, useTeamRows } from "@/components/live/Bars";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { OptionMark, optionColor } from "./OptionMark";
import { useCountdown } from "./useCountdown";

const BINGO_NUMBERS = Array.from({ length: 75 }, (_, i) => i + 1);

export function GameStage({ game }: { game: GameView }) {
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-[1.5cqw] px-[3cqw] text-center">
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

/** 3, 2, 1: each number is a new element, so it pops again. */
function GetReady({ left }: { left: number }) {
  return (
    <p key={left} className="m-auto animate-pop font-display text-[20cqw] leading-none text-accent tabular-nums">
      {left}
    </p>
  );
}

function Race({ game }: { game: Extract<GameView, { kind: "race" }> }) {
  const { t } = useI18n();
  const ready = useCountdown(game.startsAt);
  const teams = useTeamRows(game.leaders);
  if (game.phase === "open" && ready > 0) {
    return (
      <>
        <h2 className="text-[4cqw] font-bold">{t.game.shakeNow}</h2>
        <GetReady left={ready} />
      </>
    );
  }
  return (
    <>
      {game.phase === "open" ? (
        <Countdown endsAt={game.endsAt} />
      ) : (
        <h2 className="text-[4cqw] font-bold">{t.game.timeUp}</h2>
      )}
      <div className="w-full text-left text-[2.6cqw]">
        {game.leaders.length > 0 ? (
          <Bars rows={game.mode === "SOLO" ? game.leaders : teams} split />
        ) : (
          <p className="text-center">{t.game.shakeNow}</p>
        )}
      </div>
    </>
  );
}

function Quiz({ game }: { game: Extract<GameView, { kind: "quiz" }> }) {
  const { t } = useI18n();
  const ready = useCountdown(game.startsAt);
  if (game.phase === "board") {
    return (
      <>
        <h2 className="text-[3.6cqw] font-bold">{t.game.leaderboard}</h2>
        <div className="w-full text-left text-[2.6cqw]">
          <Bars rows={game.leaders} split />
        </div>
      </>
    );
  }
  return (
    <>
      <h2 className="line-clamp-3 text-[3.8cqw] leading-[1.35] font-bold">{game.question}</h2>
      {game.phase === "open" && ready > 0 ? (
        <GetReady left={ready} />
      ) : game.phase === "open" ? (
        <>
          <Countdown endsAt={game.endsAt} />
          <ol className="grid w-full grid-cols-2 gap-[1.2cqw] text-[2.6cqw]">
            {game.options.map((option, i) => (
              <li
                key={i}
                className={cn(
                  "flex items-center gap-[1.2cqw] rounded-[1.4cqw] px-[2cqw] py-[1.2cqw] text-left font-bold text-carbon",
                  optionColor(i)
                )}
              >
                <OptionMark index={i} />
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
