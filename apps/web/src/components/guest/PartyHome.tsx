"use client";

import { cueSchema, type EventAccess, type Points, type RoomState } from "@tan-party/contracts";
import { CalendarDays, Check, Gift, MessageSquareText, Mic, Shirt, Star, Trophy } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Tag";
import type { GuestTab } from "@/components/guest/GuestNav";
import { useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath, prizePhotoUrl } from "@/lib/live";
import { cn } from "@/lib/utils";

const cuesSchema = z.array(cueSchema);

interface Props {
  access: EventAccess;
  state: RoomState | null;
  /** How many winners of the running draw may be shown. */
  revealed: number;
  points: Points | null;
  onTab: (tab: GuestTab) => void;
}

/** What is happening right now, then what this guest has collected. */
export function PartyHome({ access: { event, guest, wins }, state, revealed, points, onTab }: Props) {
  const { t, loc } = useI18n();
  const cues = useApi(`${livePath(event.id)}/cues`, cuesSchema);
  const karaoke = state?.karaoke;
  const isDrawing = revealed < (state?.draw?.winners.length ?? 0);
  return (
    <>
      <Now guestId={guest?.id} state={state} revealed={revealed} onTab={onTab} />

      <section className="flex items-center gap-3 rounded-card border border-line bg-wash p-4">
        <Star size={24} aria-hidden className="shrink-0 text-carbon" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t.points.mine}</p>
          <p className="text-sm text-ink-muted">
            {points?.rank ? fill(t.points.rank, { n: points.rank }) : t.points.hint}
          </p>
        </div>
        <p className="font-mono text-2xl font-semibold tabular-nums">{points?.score ?? 0}</p>
      </section>

      {wins.length > 0 && !isDrawing ? (
        <section className="flex flex-col gap-3 rounded-card border border-line bg-paper p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Gift size={18} aria-hidden />
            {t.guest.myPrizes}
          </h2>
          <ul className="flex flex-col gap-3">
            {wins.map((win) => (
              <li key={win.id} className="flex items-center gap-3">
                {win.photoId ? (
                  <img
                    src={prizePhotoUrl(event.id, win.photoId)}
                    alt=""
                    className="size-14 shrink-0 rounded-lg border border-line object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="font-semibold break-words">{loc(win.prizeName)}</p>
                  <p className="flex items-center gap-1 text-sm text-ink-muted">
                    {win.claimedAt ? <Check size={16} aria-hidden /> : null}
                    {win.claimedAt ? t.guest.claimed : t.guest.claim}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {karaoke?.now ? (
        <section className="flex items-center gap-3 rounded-card border border-line bg-paper p-4">
          <Mic size={22} aria-hidden className="shrink-0 text-ink-muted" />
          <div className="min-w-0">
            <p className="text-sm text-ink-muted">
              {t.song.nowSinging} {karaoke.now.singer}
            </p>
            <p className="truncate font-semibold">{karaoke.now.title}</p>
          </div>
        </section>
      ) : null}

      {cues.data && cues.data.length > 0 ? (
        <section className="flex flex-col gap-2 rounded-card border border-line bg-paper p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarDays size={18} aria-hidden />
            {t.guest.schedule}
          </h2>
          <ol className="divide-y divide-line">
            {cues.data.map((cue, index) => {
              const isCurrent = cue.id === state?.cueId;
              return (
                <li
                  key={cue.id}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-3 py-2 text-sm first:pt-0 last:pb-0",
                    isCurrent && "font-semibold"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs tabular-nums",
                      isCurrent ? "border-carbon bg-carbon text-paper" : "border-line-strong bg-paper text-ink-muted"
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{cue.title}</span>
                  {isCurrent ? <Tag tone="ok">{t.guest.nowPlaying}</Tag> : null}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </>
  );
}

function Now({
  guestId,
  state,
  revealed,
  onTab
}: {
  guestId: string | undefined;
  state: RoomState | null;
  revealed: number;
  onTab: (tab: GuestTab) => void;
}) {
  const { t, loc } = useI18n();
  const draw = state?.scene === "draw" ? state.draw : null;
  const shown = draw?.winners.slice(0, revealed) ?? [];
  const isDrawing = draw !== null && shown.length < draw.winners.length;
  const won = shown.some((winner) => winner.guestId === guestId);
  const vote = state?.scene === "vote" ? state.vote : null;
  const isLiveMoment = Boolean(draw || vote);

  return (
    <section
      role="status"
      className={cn(
        "flex flex-col items-center gap-3 rounded-card border px-5 py-7 text-center",
        won
          ? "border-carbon bg-carbon text-paper"
          : isLiveMoment
            ? "on-dark border-transparent bg-stage text-paper"
            : "border-line bg-wash text-carbon"
      )}
    >
      {draw && won ? (
        <>
          <Trophy size={40} aria-hidden />
          <p className="text-3xl font-semibold">{t.guest.youWon}</p>
          <p className="text-lg font-semibold">{loc(draw.prizeName)}</p>
          <p className="text-sm opacity-80">{t.guest.claim}</p>
        </>
      ) : draw ? (
        <>
          <p className="text-sm opacity-80">{loc(draw.prizeName)}</p>
          {isDrawing ? <p className="animate-tally text-xl font-semibold">{t.guest.drawing}</p> : null}
          {shown.length > 0 ? (
            <>
              <h2 className="text-base font-semibold">{t.guest.winnersAre}</h2>
              <ul className="flex flex-col gap-1 text-xl font-semibold">
                {shown.map((winner) => (
                  <li key={winner.id} className="animate-pop">
                    {winner.name}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : state?.scene === "draw" && state.prize ? (
        <>
          <p className="text-sm opacity-80">{t.guest.nextPrize}</p>
          <p className="text-2xl font-semibold">{loc(state.prize.name)}</p>
        </>
      ) : vote ? (
        <>
          <p className="text-2xl font-semibold">{loc(vote.name)}</p>
          {vote.podium.length > 0 ? (
            <ol className="flex flex-col gap-1 text-lg font-semibold">
              {vote.podium.map((entry) => (
                <li key={entry.photoId}>
                  {entry.rank === 1 ? t.stage.winner : fill(t.stage.place, { n: entry.rank })}: {entry.name}
                </li>
              ))}
            </ol>
          ) : vote.status === "OPEN" ? (
            <>
              <p className="text-sm opacity-80">{t.contest.voteOpen}</p>
              <Button variant="primary" onClick={() => onTab("title")}>
                {t.contest.goVote}
              </Button>
            </>
          ) : (
            <p className="text-sm opacity-80">{t.stage.votingClosed}</p>
          )}
        </>
      ) : (
        <>
          <p className="text-xl font-semibold">{t.guest.waiting}</p>
          <p className="text-sm text-ink-muted">{t.guest.waitingHint}</p>
          <div className="mt-2 grid w-full grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onTab("wall")}
              className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-card border border-line bg-paper px-2 py-3 text-xs font-medium text-carbon hover:bg-mist"
            >
              <MessageSquareText size={18} aria-hidden />
              <span className="truncate">{t.guest.quickWall}</span>
            </button>
            <button
              type="button"
              onClick={() => onTab("song")}
              className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-card border border-line bg-paper px-2 py-3 text-xs font-medium text-carbon hover:bg-mist"
            >
              <Mic size={18} aria-hidden />
              <span className="truncate">{t.guest.quickSong}</span>
            </button>
            <button
              type="button"
              onClick={() => onTab("title")}
              className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-card border border-line bg-paper px-2 py-3 text-xs font-medium text-carbon hover:bg-mist"
            >
              <Shirt size={18} aria-hidden />
              <span className="truncate">{t.guest.quickVote}</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
}
