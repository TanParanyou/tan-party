"use client";

import {
  contestSchema,
  tallySchema,
  type ContestEntry,
  type PodiumEntry,
  type PublicEvent,
  type StageVote
} from "@tan-party/contracts";
import { useEffect, useState } from "react";
import { EntryPhoto } from "@/components/contest/EntryPhoto";
import { QrCode } from "@/components/QrCode";
import { useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Confetti } from "./Confetti";

const REFRESH_MS = 4_000;
const PAGE_MS = 7_000;
const PAGE_SIZE = 5;

export function VoteScene({
  event,
  vote,
  joinUrl
}: {
  event: PublicEvent;
  vote: StageVote | null;
  joinUrl: string;
}) {
  const { t, loc } = useI18n();
  const announced = vote !== null && vote.podium.length > 0;
  return (
    <div className="flex h-full flex-col gap-[1.6cqw] px-[3cqw] py-[2.5cqw]">
      <header className="flex shrink-0 items-center justify-between gap-[2cqw]">
        <div className="min-w-0">
          <p className="font-display text-[2.4cqw] leading-none text-ribbon">{t.stage.costume}</p>
          <h2 className="line-clamp-1 text-[4.2cqw] leading-[1.35] font-bold">
            {vote ? loc(vote.name) : t.contest.title}
          </h2>
        </div>
        {announced ? null : (
          <div className="flex shrink-0 items-center gap-[1cqw] rounded-[1cqw] bg-paper p-[0.6cqw] pr-[1.4cqw] text-carbon">
            <QrCode value={joinUrl} label={t.stage.qrAlt} className="w-[9cqw]" />
            <div>
              <p className="text-[1.6cqw] font-bold">{t.stage.scanToVote}</p>
              <p className="font-display text-[2.6cqw] leading-tight">{event.code}</p>
            </div>
          </div>
        )}
      </header>
      {announced ? (
        <Podium eventId={event.id} vote={vote} />
      ) : (
        <Gallery key={vote?.categoryId} eventId={event.id} vote={vote} />
      )}
    </div>
  );
}

function Gallery({ eventId, vote }: { eventId: string; vote: StageVote | null }) {
  const { t } = useI18n();
  const base = `/v1/events/${eventId}/contest`;
  const contest = useApi(base, contestSchema, { refetchInterval: REFRESH_MS });
  const isOpen = vote?.status === "OPEN";
  const tally = useApi(`${base}/categories/${vote?.categoryId}/tally`, tallySchema, {
    enabled: isOpen,
    ...(isOpen ? { refetchInterval: REFRESH_MS } : {})
  });
  const scores = isOpen && !vote.blind ? tally.data?.scores : null;
  const entries = contest.data?.entries ?? [];

  // Live scores show the leaders; otherwise the pages turn so every costume gets seen
  const pages = scores ? 1 : Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (pages === 1) return;
    const timer = setInterval(() => setPage((n) => n + 1), PAGE_MS);
    return () => clearInterval(timer);
  }, [pages]);

  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const shown: (ContestEntry & { votes?: number })[] = scores
    ? scores
        .slice(0, PAGE_SIZE)
        .flatMap(({ entryId, votes }) => {
          const entry = byId.get(entryId);
          return entry ? [{ ...entry, votes }] : [];
        })
    : entries.slice((page % pages) * PAGE_SIZE, ((page % pages) + 1) * PAGE_SIZE);

  return (
    <>
      <ul className="flex min-h-0 flex-1 items-center justify-center gap-[1.4cqw]">
        {shown.map((entry) => (
          <li
            key={entry.id}
            className="flex w-[17cqw] animate-pop flex-col overflow-hidden rounded-[1.4cqw] bg-paper text-carbon"
          >
            <EntryPhoto eventId={eventId} entry={entry} />
            <div className="px-[1cqw] py-[0.6cqw] text-center">
              <p className="truncate text-[1.8cqw] leading-[1.4] font-bold">{entry.name}</p>
              {entry.votes === undefined ? null : (
                <p className="text-[1.7cqw] font-bold tabular-nums">{fill(t.stage.votes, { n: entry.votes })}</p>
              )}
            </div>
          </li>
        ))}
        {contest.data && entries.length === 0 ? (
          <li className="text-[3.4cqw] font-bold">{t.contest.noEntries}</li>
        ) : null}
      </ul>
      {vote ? (
        <p className="shrink-0 text-center text-[2.2cqw] font-bold">
          {vote.status === "CLOSED"
            ? t.stage.votingClosed
            : isOpen
              ? fill(t.vote.voters, { n: tally.data?.voters ?? 0 })
              : null}
        </p>
      ) : null}
    </>
  );
}

function Podium({ eventId, vote }: { eventId: string; vote: StageVote }) {
  // Best place in the middle once everyone is announced would reshuffle the picture mid-show,
  // so places simply line up left to right as they are called
  const best = Math.min(...vote.podium.map((entry) => entry.rank));
  const crowded = vote.podium.length > 3;
  return (
    <ol role="status" className="flex min-h-0 flex-1 items-end justify-center gap-[2cqw]">
      {vote.isFinal ? <Confetti /> : null}
      {vote.podium.map((entry) => (
        <PodiumCard
          key={entry.photoId}
          eventId={eventId}
          entry={entry}
          isLatest={entry.rank === best}
          crowded={crowded}
        />
      ))}
    </ol>
  );
}

function PodiumCard({
  eventId,
  entry,
  isLatest,
  crowded
}: {
  eventId: string;
  entry: PodiumEntry;
  isLatest: boolean;
  crowded: boolean;
}) {
  const { t } = useI18n();
  const width = crowded ? "w-[14cqw]" : isLatest ? "w-[24cqw]" : "w-[19cqw]";
  return (
    <li
      className={cn(
        "flex animate-pop flex-col overflow-hidden rounded-[1.6cqw] text-carbon",
        width,
        isLatest ? "bg-accent" : "bg-paper"
      )}
    >
      <EntryPhoto eventId={eventId} entry={entry} />
      <div className="px-[1cqw] py-[0.8cqw] text-center">
        <p className="text-[1.8cqw] font-bold">
          {entry.rank === 1 ? t.stage.winner : fill(t.stage.place, { n: entry.rank })}
        </p>
        <p className={cn("truncate leading-[1.4] font-bold", isLatest && !crowded ? "text-[2.8cqw]" : "text-[2cqw]")}>
          {entry.name}
        </p>
        <p className="text-[1.6cqw] tabular-nums">{fill(t.stage.votes, { n: entry.votes })}</p>
      </div>
    </li>
  );
}
