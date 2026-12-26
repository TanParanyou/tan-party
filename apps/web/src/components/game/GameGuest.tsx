"use client";

import {
  bingoCard,
  hasBingo,
  MAX_SHAKES_PER_BATCH,
  SHAKE_BATCH_MS,
  type ClientMessage,
  type GameView,
  type PlayerView,
  type Points,
  type ThemePreset
} from "@tan-party/contracts";
import { Check, Gamepad2, Minimize2, Vibrate, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Bars } from "@/components/live/Bars";
import { Button } from "@/components/ui/Button";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { OptionMark, optionColor } from "./OptionMark";
import { useCountdown } from "./useCountdown";

interface Props {
  game: GameView;
  theme: ThemePreset;
  player: PlayerView | null;
  guestId: string;
  points: Points | null;
  send: (message: ClientMessage) => boolean;
}

/** Takes over the whole phone while the MC runs a game; guests can minimize it and return anytime. */
export function GameGuest(props: Props) {
  const { t } = useI18n();
  const { game, theme } = props;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [minimized, setMinimized] = useState(false);
  // A stale answer from the previous game must not show on this one
  const player = props.player?.gameId === game.id ? props.player : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!minimized && !dialog.open) dialog.showModal();
    if (minimized && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [minimized]);

  if (minimized) {
    return (
      <Button
        variant="primary"
        className="fixed right-4 bottom-20 z-20 px-4"
        onClick={() => setMinimized(false)}
      >
        <Gamepad2 size={18} aria-hidden />
        {t.game.backToGame}
      </Button>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      data-theme={theme}
      aria-label={t.game[game.kind]}
      onCancel={(event) => {
        event.preventDefault();
        setMinimized(true);
      }}
      className="live on-dark m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 bg-stage p-0 text-paper"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col items-center gap-5 px-4 py-6 text-center">
        <div className="flex w-full items-center justify-between gap-2">
          <span className="size-11 shrink-0" aria-hidden />
          <p className="font-display text-2xl text-ribbon">{t.game[game.kind]}</p>
          <button
            type="button"
            aria-label={t.game.minimize}
            onClick={() => setMinimized(true)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line-strong text-paper hover:bg-stage-surface"
          >
            <Minimize2 size={18} aria-hidden />
          </button>
        </div>
        {game.kind === "race" ? <Race {...props} game={game} player={player} /> : null}
        {game.kind === "quiz" || game.kind === "poll" ? <Choice {...props} game={game} player={player} /> : null}
        {game.kind === "bingo" ? <Bingo {...props} game={game} player={player} /> : null}
      </div>
    </dialog>
  );
}

/** iOS only hands out motion data after a tap asks for it. */
type MotionPermission = { requestPermission?: () => Promise<string> };
const motionApi = () => window.DeviceMotionEvent as unknown as MotionPermission | undefined;

/** 3, 2, 1: each number is a new element, so it pops again. */
function GetReady({ left }: { left: number }) {
  return (
    <p key={left} role="timer" className="my-auto animate-pop font-display text-[10rem] leading-none text-accent tabular-nums">
      {left}
    </p>
  );
}

/** What the party score is now that this round has been added to it. */
function PartyPoints({ points }: { points: Points | null }) {
  const { t } = useI18n();
  if (!points?.rank) return null;
  return (
    <p className="rounded-full border border-paper px-4 py-2 font-bold">
      {fill(t.points.total, { n: points.score, rank: points.rank })}
    </p>
  );
}

function Race({ game, player, points, send }: Props & { game: Extract<GameView, { kind: "race" }> }) {
  const { t } = useI18n();
  const ready = useCountdown(game.startsAt);
  const left = useCountdown(game.endsAt);
  const pending = useRef(0);
  const [taps, setTaps] = useState(0);
  const [motion, setMotion] = useState(false);
  const open = game.phase === "open" && ready === 0 && left > 0;
  const score = player?.score ?? 0;

  const count = () => {
    pending.current += 1;
    setTaps((n) => n + 1);
  };
  const countRef = useRef(count);
  countRef.current = count;

  // After a reload or a lost connection, carry on from what the room already counted
  useEffect(() => setTaps((n) => Math.max(n, score)), [score]);
  useEffect(() => {
    if (open) navigator.vibrate?.(200);
  }, [open]);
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
    void motionApi()?.requestPermission?.().then(() => setMotion(true)).catch(() => undefined);
  };

  const motionButton =
    motionApi()?.requestPermission && !motion ? (
      <Button onClick={askMotion}>
        <Vibrate size={18} aria-hidden />
        {t.game.enableShake}
      </Button>
    ) : null;

  if (game.phase === "open" && ready > 0) {
    return (
      <>
        <h2 className="text-2xl font-bold">{t.game.shakeNow}</h2>
        <GetReady left={ready} />
        {motionButton}
      </>
    );
  }
  if (!open) {
    return (
      <>
        <h2 className="text-3xl font-bold">{t.game.timeUp}</h2>
        <p className="font-display text-7xl tabular-nums">{Math.max(score, taps)}</p>
        <PartyPoints points={points} />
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
      {motionButton}
    </>
  );
}

function Choice({
  game,
  player,
  points,
  send
}: Props & { game: Extract<GameView, { kind: "quiz" | "poll" }> }) {
  const { t } = useI18n();
  // Shown the moment it is tapped, without waiting for the room to confirm
  const [tapped, setTapped] = useState<number | null>(null);
  const chosen = player?.choice ?? tapped;
  const open = game.phase === "open";
  const ready = useCountdown(game.kind === "quiz" ? game.startsAt : 0);
  const left = useCountdown(game.kind === "quiz" ? game.endsAt : 0);
  const isTimeUp = game.kind === "quiz" && left === 0;
  const revealed = game.kind === "quiz" && !open;
  return (
    <>
      <h2 className="text-2xl font-bold break-words">{game.question}</h2>
      {open && ready > 0 ? (
        <GetReady left={ready} />
      ) : revealed ? (
        <div role="status" className="flex flex-col items-center gap-2">
          {player?.correct ? <Check size={48} aria-hidden /> : <X size={48} aria-hidden />}
          <p className="text-3xl font-bold">{player?.correct ? t.game.right : t.game.wrong}</p>
          <p className="text-xl font-bold tabular-nums">{fill(t.game.yourScore, { n: player?.score ?? 0 })}</p>
          <p>
            {t.game.answerIs} {game.options[game.correct ?? 0]}
          </p>
          <PartyPoints points={points} />
        </div>
      ) : game.kind === "poll" && !open ? (
        <div className="w-full text-left">
          <Bars rows={game.options.map((name, i) => ({ name, score: game.counts[i] ?? 0 }))} />
        </div>
      ) : (
        <>
          {game.kind === "quiz" ? <p className="font-display text-5xl tabular-nums">{left}</p> : null}
          <div role="group" aria-label={game.question} className="flex w-full flex-col gap-3">
            {game.options.map((option, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={chosen === i}
                disabled={chosen !== null || isTimeUp}
                onClick={() => {
                  if (send({ type: "answer", gameId: game.id, option: i })) setTapped(i);
                }}
                className={cn(
                  "flex min-h-16 items-center gap-3 rounded-[18px] border-2 px-4 py-2 text-left text-lg font-bold text-carbon transition-transform active:scale-95",
                  optionColor(i),
                  chosen === i ? "border-paper outline-4 outline-ribbon" : "border-carbon",
                  chosen !== null && chosen !== i && "opacity-40"
                )}
              >
                <OptionMark index={i} />
                <span className="min-w-0 flex-1 break-words">{option}</span>
                {chosen === i ? <Check aria-hidden /> : null}
              </button>
            ))}
          </div>
          <p role="status">{chosen !== null ? t.game.locked : isTimeUp ? t.game.timeUp : t.game.pickOne}</p>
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
