"use client";

import { cueSchema, type EventAccess, type Points, type RoomState } from "@tan-party/contracts";
import { CalendarDays, Check, Gift, MessageSquareText, Mic, Shirt, Star, Trophy } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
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

      <section className="flex items-center gap-3 rounded-card border border-carbon bg-wash p-4">
        <Star size={28} aria-hidden className="shrink-0 fill-accent" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{t.points.mine}</p>
          <p className="text-sm">
            {points?.rank ? fill(t.points.rank, { n: points.rank }) : t.points.hint}
          </p>
        </div>
        <p className="font-display text-4xl tabular-nums">{points?.score ?? 0}</p>
      </section>

      {wins.length > 0 && !isDrawing ? (
        <section className="flex flex-col gap-3 rounded-card border border-carbon p-4">
          <h2 className="flex items-center gap-2 font-bold">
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
                    className="size-14 shrink-0 rounded-[10px] border border-carbon object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="font-bold break-words">{loc(win.prizeName)}</p>
                  <p className="flex items-center gap-1 text-sm">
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
        <section className="flex items-center gap-3 rounded-card border border-carbon p-4">
          <Mic size={24} aria-hidden className="shrink-0" />
          <div className="min-w-0">
            <p className="text-sm">
              {t.song.nowSinging} {karaoke.now.singer}
            </p>
            <p className="truncate font-bold">{karaoke.now.title}</p>
          </div>
        </section>
      ) : null}

      {cues.data && cues.data.length > 0 ? (
        <section className="flex flex-col gap-2 rounded-card border border-carbon p-4">
          <h2 className="flex items-center gap-2 font-bold">
            <CalendarDays size={18} aria-hidden />
            {t.guest.schedule}
          </h2>
          <ol className="divide-y divide-carbon/20">
            {cues.data.map((cue, index) => {
              const isCurrent = cue.id === state?.cueId;
              return (
                <li
                  key={cue.id}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-3 py-2 text-sm first:pt-0 last:pb-0",
                    isCurrent && "font-bold"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border border-carbon font-mono text-xs tabular-nums",
                      isCurrent ? "bg-accent" : "bg-paper"
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{cue.title}</span>
                  {isCurrent ? (
                    <span className="shrink-0 rounded-full border border-carbon bg-accent px-2 py-0.5 text-xs">
                      {t.guest.nowPlaying}
                    </span>
                  ) : null}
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
  return (
    <section
      role="status"
      className={cn(
        "flex flex-col items-center gap-3 rounded-panel px-5 py-10 text-center",
        won ? "border border-carbon bg-accent" : "on-dark bg-stage text-paper"
      )}
    >
      {draw && won ? (
        <>
          <Trophy size={48} aria-hidden />
          <p className="text-4xl font-bold">{t.guest.youWon}</p>
          <p className="text-xl font-bold">{loc(draw.prizeName)}</p>
          <p>{t.guest.claim}</p>
        </>
      ) : draw ? (
        <>
          <p>{loc(draw.prizeName)}</p>
          {isDrawing ? <p className="animate-tally text-2xl font-bold">{t.guest.drawing}</p> : null}
          {shown.length > 0 ? (
            <>
              <h2 className="text-lg font-bold">{t.guest.winnersAre}</h2>
              <ul className="flex flex-col gap-1 text-2xl font-bold">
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
          <p>{t.guest.nextPrize}</p>
          <p className="text-3xl font-bold">{loc(state.prize.name)}</p>
        </>
      ) : vote ? (
        <>
          <p className="text-3xl font-bold">{loc(vote.name)}</p>
          {vote.podium.length > 0 ? (
            <ol className="flex flex-col gap-1 text-xl font-bold">
              {vote.podium.map((entry) => (
                <li key={entry.photoId}>
                  {entry.rank === 1 ? t.stage.winner : fill(t.stage.place, { n: entry.rank })}: {entry.name}
                </li>
              ))}
            </ol>
          ) : vote.status === "OPEN" ? (
            <>
              <p>{t.contest.voteOpen}</p>
              <Button variant="accent" className="min-h-14 px-8 text-base" onClick={() => onTab("title")}>
                {t.contest.goVote}
              </Button>
            </>
          ) : (
            <p>{t.stage.votingClosed}</p>
          )}
        </>
      ) : (
        <>
          <p className="text-3xl font-bold">{t.guest.waiting}</p>
          <p>{t.guest.waitingHint}</p>
          <div className="mt-2 grid w-full grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onTab("wall")}
              className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-card border border-paper/20 bg-stage-surface px-2 py-3 text-xs font-bold text-paper transition-transform active:scale-95"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-accent text-carbon">
                <MessageSquareText size={18} aria-hidden />
              </span>
              <span className="truncate">{t.guest.quickWall}</span>
            </button>
            <button
              type="button"
              onClick={() => onTab("song")}
              className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-card border border-paper/20 bg-stage-surface px-2 py-3 text-xs font-bold text-paper transition-transform active:scale-95"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-accent-2 text-carbon">
                <Mic size={18} aria-hidden />
              </span>
              <span className="truncate">{t.guest.quickSong}</span>
            </button>
            <button
              type="button"
              onClick={() => onTab("title")}
              className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-card border border-paper/20 bg-stage-surface px-2 py-3 text-xs font-bold text-paper transition-transform active:scale-95"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-highlight text-carbon">
                <Shirt size={18} aria-hidden />
              </span>
              <span className="truncate">{t.guest.quickVote}</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
}
