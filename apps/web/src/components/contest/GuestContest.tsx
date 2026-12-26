"use client";

import {
  contestSchema,
  myContestSchema,
  type CastVoteInput,
  type Contest,
  type ContestEntry,
  type MyContest,
  type VoteCategory
} from "@tan-party/contracts";
import { Check, Vote } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Tag } from "@/components/ui/Tag";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { EntryPhoto } from "./EntryPhoto";
import { PhotoPicker } from "./PhotoPicker";

export const contestPaths = (eventId: string) => {
  const base = `/v1/events/${eventId}/contest`;
  return { base, me: `${base}/me` };
};

export function GuestContest({ eventId }: { eventId: string }) {
  const { t } = useI18n();
  const { base, me } = contestPaths(eventId);
  const contest = useApi(base, contestSchema);
  const mine = useApi(me, myContestSchema);

  if (!contest.data || !mine.data) {
    return (
      <QueryGate
        error={contest.error ?? mine.error}
        onRetry={() => void Promise.all([contest.refetch(), mine.refetch()])}
      />
    );
  }
  const open = contest.data.categories.filter((category) => category.status === "OPEN");
  return (
    <div className="flex flex-col gap-8">
      {open.map((category) => (
        <Ballot key={category.id} eventId={eventId} category={category} contest={contest.data} votes={mine.data.votes} />
      ))}
      <MyEntry eventId={eventId} entry={mine.data.entry} />
      {open.length === 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">{t.contest.entries}</h2>
          <p className="rounded-card border border-dashed border-line-strong bg-wash px-4 py-8 text-center text-sm text-ink-muted">
            {contest.data.entries.length > 0 ? t.contest.notOpen : t.contest.noEntries}
          </p>
          <ul className="grid grid-cols-2 gap-3">
            {contest.data.entries.map((entry) => (
              <li key={entry.id} className="overflow-hidden rounded-card border border-line bg-paper">
                <EntryPhoto eventId={eventId} entry={entry} />
                <p className="p-3 font-semibold break-words">{entry.name}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Ballot({
  eventId,
  category,
  contest,
  votes
}: {
  eventId: string;
  category: VoteCategory;
  contest: Contest;
  votes: MyContest["votes"];
}) {
  const { t, loc } = useI18n();
  const { base, me } = contestPaths(eventId);
  const queryClient = useQueryClient();
  // Shown at once; the refresh after the request corrects it if the server disagrees
  const cast = useAction((input: CastVoteInput) => {
    void queryClient.cancelQueries({ queryKey: [me] });
    queryClient.setQueryData<MyContest>([me], (mine) => {
      if (!mine) return mine;
      const { categoryId, entryId, selected } = input;
      const others = mine.votes.filter((vote) => vote.categoryId !== categoryId || vote.entryId !== entryId);
      return { ...mine, votes: selected ? [...others, { categoryId, entryId }] : others };
    });
    return api("PUT", `${me}/votes`, input);
  }, [me, base]);
  const chosen = new Set(
    votes
      .filter((vote) => vote.categoryId === category.id)
      .map((vote) => vote.entryId)
      // A vote on an entry the team hid is given back
      .filter((entryId) => contest.entries.some((entry) => entry.id === entryId))
  );
  const left = Math.max(0, category.quota - chosen.size);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-wash p-4">
        <h2 className="text-base font-semibold">{loc(category.name)}</h2>
        <Tag tone="ok">{fill(t.contest.votesLeft, { n: left, total: category.quota })}</Tag>
      </div>
      <ErrorText error={cast.error} />
      <ul className="grid grid-cols-2 gap-3">
        {contest.entries.map((entry) => {
          const selected = chosen.has(entry.id);
          return (
            <li key={entry.id} className="flex flex-col overflow-hidden rounded-card border border-line bg-paper">
              <EntryPhoto eventId={eventId} entry={entry} />
              <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                <p className="font-semibold break-words">{entry.name}</p>
                <Button
                  variant={selected ? "primary" : "outline"}
                  aria-pressed={selected}
                  aria-label={`${t.contest.vote} ${entry.name}`}
                  disabled={!selected && left === 0}
                  onClick={() => cast.mutate({ categoryId: category.id, entryId: entry.id, selected: !selected })}
                >
                  {selected ? <Check size={18} aria-hidden /> : <Vote size={18} aria-hidden />}
                  {selected ? t.contest.voted : t.contest.vote}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MyEntry({ eventId, entry }: { eventId: string; entry: ContestEntry | null }) {
  const { t } = useI18n();
  const { me } = contestPaths(eventId);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const submit = useAction(
    async (blob: Blob) => {
      await api("POST", `${me}/entry`, blob);
      setPhoto(null);
      toast(t.contest.sent);
    },
    [me]
  );
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-wash p-4">
      <h2 className="text-base font-semibold">{entry ? t.contest[entry.status] : t.contest.submitTitle}</h2>
      {entry && !photo ? (
        <EntryPhoto eventId={eventId} entry={entry} className="w-40 rounded-card border border-line" />
      ) : null}
      {entry?.status === "APPROVED" ? null : (
        <>
          <p className="text-sm text-ink-muted">
            {!entry
              ? t.contest.submitHint
              : entry.status === "PENDING"
                ? t.contest.pendingHint
                : t.contest.rejectedHint}
          </p>
          <PhotoPicker photo={photo} onPick={setPhoto} />
          <ErrorText error={submit.error} />
          {photo ? (
            <Button variant="primary" isLoading={submit.isPending} onClick={() => submit.mutate(photo)}>
              {t.contest.submit}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
