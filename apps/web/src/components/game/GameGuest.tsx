"use client";

import {
  bingoCard,
  hasBingo,
  MAX_SHAKES_PER_BATCH,
  SHAKE_BATCH_MS,
  type ClientMessage,
  type GameView,
  type PlayerView
} from "@tan-party/contracts";
import { Check, Vibrate, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Bars } from "@/components/live/Bars";
import { Button } from "@/components/ui/Button";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useCountdown } from "./useCountdown";

interface Props {
  game: GameView;
  player: PlayerView | null;
  guestId: string;
  send: (message: ClientMessage) => void;
}

/** Takes over the whole phone while the MC runs a game. */
export function GameGuest(props: Props) {
  const { t } = useI18n();
  const { game } = props;
  // A stale answer from the previous game must not show on this one
  const player = props.player?.gameId === game.id ? props.player : null;
  return (
    <div
      role="dialog"
      aria-label={t.game[game.kind]}
      className="on-dark fixed inset-0 z-20 overflow-y-auto bg-stage text-paper"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col items-center gap-5 px-4 py-6 text-center">
        <p className="font-display text-2xl text-ribbon">{t.game[game.kind]}</p>
        {game.kind === "race" ? <Race {...props} game={game} player={player} /> : null}
        {game.kind === "quiz" || game.kind === "poll" ? <Choice {...props} game={game} player={player} /> : null}
        {game.kind === "bingo" ? <Bingo {...props} game={game} player={player} /> : null}
      </div>
    </div>
  );
}

/** iOS only hands out motion data after a tap asks for it. */
type MotionPermission = { requestPermission?: () => Promise<string> };

function Race({ game, player, send }: Props & { game: Extract<GameView, { kind: "race" }> }) {
  const { t } = useI18n();
  const left = useCountdown(game.endsAt);
  const pending = useRef(0);
  const [taps, setTaps] = useState(0);
  const [motion, setMotion] = useState(false);
  const open = game.phase === "open" && left > 0;

  const count = () => {
    pending.current += 1;
    setTaps((n) => n + 1);
  };
  const countRef = useRef(count);
  countRef.current = count;

  useEffect(() => setTaps(0), [game.id]);
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => {
      const n = Math.min(pending.current, MAX_SHAKES_PER_BATCH);
      pending.current = 0;
      if (n > 0) send({ type: "shake_batch", gameId: game.id, count: n });
    }, SHAKE_BATCH_MS);
    return () => clearInterval(timer);
  }, [open, game.id, send]);

  useEffect(() => {
    if (!open) return;
    let last = 0;
    const onMotion = (event: DeviceMotionEvent) => {
      const a = event.accelerationIncludingGravity;
      const force = Math.hypot(a?.x ?? 0, a?.y ?? 0, a?.z ?? 0);
      // Gravity alone is about 9.8; a shake is well above, at most eight a second
      if (force > 18 && event.timeStamp - last > 125) {
        last = event.timeStamp;
        countRef.current();
      }
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [open, motion]);

  const askMotion = () => {
    const api = window.DeviceMotionEvent as unknown as MotionPermission | undefined;
    void api?.requestPermission?.().then(() => setMotion(true)).catch(() => undefined);
  };

  if (!open) {
    return (
      <>
        <h2 className="text-3xl font-bold">{t.game.timeUp}</h2>
        <p className="font-display text-7xl tabular-nums">{player?.score ?? taps}</p>
        <div className="w-full text-left">
          <Bars rows={game.leaders} />
        </div>
      </>
    );
  }
  return (
    <>
      <p className="font-display text-5xl tabular-nums">{left}</p>
      <button
        type="button"
        onPointerDown={count}
        onKeyDown={(event) => {
          if (!event.repeat && (event.key === "Enter" || event.key === " ")) count();
        }}
        className="flex aspect-square w-full max-w-72 touch-manipulation flex-col items-center justify-center gap-2 rounded-full bg-accent text-carbon select-none active:scale-95"
      >
        <span className="font-display text-7xl tabular-nums">{taps}</span>
        <span className="text-lg font-bold">{t.game.tapOrShake}</span>
      </button>
      <Button onClick={askMotion}>
        <Vibrate size={18} aria-hidden />
        {t.game.enableShake}
      </Button>
    </>
  );
}

function Choice({
  game,
  player,
  send
}: Props & { game: Extract<GameView, { kind: "quiz" | "poll" }> }) {
  const { t } = useI18n();
  const chosen = player?.choice ?? null;
  const open = game.phase === "open";
  const revealed = game.kind === "quiz" && !open;
  return (
    <>
      <h2 className="text-2xl font-bold break-words">{game.question}</h2>
      {revealed ? (
        <div role="status" className="flex flex-col items-center gap-2">
          {player?.correct ? <Check size={48} aria-hidden /> : <X size={48} aria-hidden />}
          <p className="text-3xl font-bold">{player?.correct ? t.game.right : t.game.wrong}</p>
          <p className="text-xl font-bold tabular-nums">{fill(t.game.yourScore, { n: player?.score ?? 0 })}</p>
          <p>
            {t.game.answerIs} {game.options[game.correct ?? 0]}
          </p>
        </div>
      ) : game.kind === "poll" && !open ? (
        <div className="w-full text-left">
          <Bars rows={game.options.map((name, i) => ({ name, score: game.counts[i] ?? 0 }))} />
        </div>
      ) : (
        <>
          <div role="group" aria-label={game.question} className="flex w-full flex-col gap-3">
            {game.options.map((option, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={chosen === i}
                disabled={chosen !== null}
                onClick={() => send({ type: "answer", gameId: game.id, option: i })}
                className={cn(
                  "min-h-16 rounded-[18px] border border-paper px-4 text-lg font-bold break-words disabled:opacity-60",
                  chosen === i ? "bg-accent text-carbon disabled:opacity-100" : "bg-stage-surface"
                )}
              >
                {option}
              </button>
            ))}
          </div>
          <p role="status">{chosen === null ? t.game.pickOne : t.game.locked}</p>
        </>
      )}
    </>
  );
}

function Bingo({ game, player, guestId, send }: Props & { game: Extract<GameView, { kind: "bingo" }> }) {
  const { t } = useI18n();
  const card = bingoCard(game.id + guestId);
  const ready = hasBingo(card, game.drawn);
  return (
    <>
      <p role="status" className="text-lg font-bold">
        {fill(t.game.lastNumber, { n: game.drawn.at(-1) ?? "-" })}
      </p>
      <ol className="grid w-full grid-cols-5 gap-2">
        {card.map((n, i) => {
          const marked = n === 0 || game.drawn.includes(n);
          return (
            <li
              key={i}
              className={cn(
                "flex aspect-square items-center justify-center rounded-[12px] border border-paper text-xl font-bold tabular-nums",
                marked && "bg-accent text-carbon"
              )}
            >
              {n === 0 ? <Check aria-label={t.game.free} /> : n}
              {marked && n !== 0 ? <span className="sr-only"> {t.game.marked}</span> : null}
            </li>
          );
        })}
      </ol>
      {player?.bingo ? (
        <p role="status" className="text-3xl font-bold">
          {t.game.youBingo}
        </p>
      ) : (
        <Button
          variant="accent"
          className="min-h-16 w-full text-2xl"
          disabled={!ready}
          onClick={() => send({ type: "bingo_claim", gameId: game.id })}
        >
          BINGO
        </Button>
      )}
    </>
  );
}
