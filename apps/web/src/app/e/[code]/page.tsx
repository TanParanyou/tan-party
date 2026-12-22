"use client";

import {
  eventAccessSchema,
  guestSearchResultSchema,
  publicEventSchema,
  type EventAccess,
  type GuestSearchResult,
  type JoinEventInput,
  type PublicEvent
} from "@tan-party/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Gift, Trophy } from "lucide-react";
import { useParams } from "next/navigation";
import { useDeferredValue, useEffect, useState } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/AppHeader";
import { contestPaths, GuestContest } from "@/components/contest/GuestContest";
import { GameGuest } from "@/components/game/GameGuest";
import { ReactionBar } from "@/components/live/Reactions";
import { GuestSongs } from "@/components/live/SongQueue";
import { GuestWall } from "@/components/live/Wall";
import { EventLogo } from "@/components/EventLogo";
import { RoomStatus } from "@/components/RoomStatus";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Input, Segmented } from "@/components/ui/Field";
import { api, ApiError, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { useRoom } from "@/lib/use-room";

const searchSchema = z.array(guestSearchResultSchema);
const mePath = (eventId: string) => `/v1/events/${eventId}/me`;

/**
 * Null means "not checked in yet". Treating that as data, not an error, keeps the join form
 * (and whatever is typed in it) mounted while the query refetches on window focus.
 */
function useMe(eventId: string | undefined) {
  const path = mePath(eventId ?? "");
  return useQuery({
    queryKey: [path],
    enabled: Boolean(eventId),
    queryFn: async () => {
      try {
        return eventAccessSchema.parse(await api("GET", path));
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) return null;
        throw error;
      }
    }
  });
}

export default function GuestPage() {
  const { code } = useParams<{ code: string }>();
  const event = useApi(`/v1/join/${code}`, publicEventSchema);
  const me = useMe(event.data?.id);

  if (event.data && me.data === null) return <Join event={event.data} />;
  if (event.data && me.data) return <GuestHome access={me.data} />;
  return (
    <>
      <AppHeader />
      <QueryGate
        error={event.error ?? me.error}
        onRetry={() => void (event.data ? me.refetch() : event.refetch())}
      />
    </>
  );
}

function Join({ event }: { event: PublicEvent }) {
  const { t, loc } = useI18n();
  const base = `/v1/join/${event.code}`;
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<GuestSearchResult | null>(null);
  const search = useDeferredValue(query).trim();
  const byName = event.checkinMode === "NAME";
  const results = useApi(
    `${base}/guests?q=${encodeURIComponent(search)}`,
    searchSchema,
    { enabled: byName && search.length >= 2 }
  );
  const join = useAction((input: JoinEventInput) => api("POST", `${base}/join`, input), [mePath(event.id)]);

  return (
    <div data-theme={event.theme}>
      <AppHeader title={loc(event.name)} />
      <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-8">
        {byName ? (
          <section className="flex flex-col gap-3">
            <Input
              label={t.guest.findName}
              type="search"
              autoComplete="off"
              value={query}
              onChange={(change) => setQuery(change.target.value)}
              className="h-14 text-lg"
            />
            {results.data && results.data.length > 0 ? (
              <ul className="overflow-hidden rounded-[18px] border border-carbon">
                {results.data.map((guest) => (
                  <li key={guest.id} className="border-b border-carbon/20 last:border-0">
                    <button
                      type="button"
                      onClick={() => {
                        join.reset();
                        setPicked(guest);
                      }}
                      className="flex min-h-14 w-full flex-col justify-center px-4 py-2 text-left active:bg-wash"
                    >
                      <span className="font-bold">{guest.name}</span>
                      {guest.department ? (
                        <span className="text-sm text-ink-muted">{guest.department}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status" className="text-sm text-ink-muted">
                {results.data ? t.guest.noMatch : t.guest.findHint}
              </p>
            )}
            <ErrorText error={results.error} />
          </section>
        ) : (
          <form
            onSubmit={(submit) => {
              submit.preventDefault();
              join.mutate({ mode: "CODE", code: String(new FormData(submit.currentTarget).get("code")) });
            }}
            className="flex flex-col gap-3"
          >
            <Input label={t.guest.enterCode} name="code" autoComplete="off" required maxLength={40} className="h-14 text-lg" />
            <Button type="submit" variant="accent" isLoading={join.isPending} className="min-h-14 text-base">
              {t.guest.checkin}
            </Button>
          </form>
        )}
        {event.openJoin ? (
          <form
            onSubmit={(submit) => {
              submit.preventDefault();
              join.mutate({ mode: "OPEN", name: String(new FormData(submit.currentTarget).get("name")) });
            }}
            className="flex flex-col gap-3 rounded-[18px] border border-carbon bg-wash p-4"
          >
            <h2 className="font-bold">{t.guest.openTitle}</h2>
            <Input label={t.guest.openName} name="name" autoComplete="name" required maxLength={120} />
            <Button type="submit" isLoading={join.isPending}>
              {t.guest.checkin}
            </Button>
          </form>
        ) : null}
        {picked ? null : <ErrorText error={join.error} />}
      </main>
      {picked ? (
        <ConfirmDialog
          title={fill(t.guest.confirmTitle, { name: picked.name })}
          body={t.guest.confirmBody}
          confirmLabel={t.guest.confirm}
          variant="accent"
          isLoading={join.isPending}
          error={join.error}
          onConfirm={() => join.mutate({ mode: "NAME", guestId: picked.id })}
          onClose={() => setPicked(null)}
        />
      ) : null}
    </div>
  );
}

function GuestHome({ access: { event, guest, wins } }: { access: EventAccess }) {
  const { t, loc } = useI18n();
  const { status, state, isDrawing, player, send } = useRoom(event.id, "guest");
  const { refetch } = useMe(event.id);
  const draw = state?.scene === "draw" ? state.draw : null;
  const won = draw?.winners.some((winner) => winner.guestId === guest?.id) ?? false;

  // Refetch only when this guest's own prizes may have changed, not on every draw for every phone
  const affected = won || wins.length > 0;
  const drawId = isDrawing ? null : draw?.id;
  useEffect(() => {
    if (drawId && affected) void refetch();
  }, [drawId, affected, refetch]);

  // The room says when a category opens, closes or is announced; the ballot itself comes from the API
  const [tab, setTab] = useState<"party" | "song" | "wall" | "title">("party");
  const queryClient = useQueryClient();
  const vote = state?.vote;
  const voteKey = vote ? `${vote.categoryId}${vote.status}` : null;
  useEffect(() => {
    if (voteKey) void queryClient.invalidateQueries({ queryKey: [contestPaths(event.id).base] });
  }, [voteKey, queryClient, event.id]);
  const podium = state?.scene === "vote" ? (vote?.podium ?? []) : [];

  return (
    <div data-theme={event.theme} className="flex min-h-dvh flex-col">
      <AppHeader title={loc(event.name)} />
      <EventLogo event={event} className="mx-auto mt-3 max-h-16 max-w-[60%] object-contain" />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xl font-bold break-words">{guest?.name}</p>
            {guest?.tableNo ? <p>{fill(t.guest.table, { n: guest.tableNo })}</p> : null}
          </div>
          {guest?.checkedInAt ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-carbon bg-mint px-3 py-1 text-sm font-bold">
              <Check size={16} aria-hidden />
              {t.guest.checkedIn}
            </span>
          ) : null}
        </div>

        <Segmented
          label={loc(event.name)}
          value={tab}
          onChange={setTab}
          options={(["party", "song", "wall", "title"] as const).map((value) => ({
            value,
            label: t.tabs[value]
          }))}
        />
        {tab === "title" ? <GuestContest eventId={event.id} /> : null}
        {tab === "song" ? <GuestSongs eventId={event.id} /> : null}
        {tab === "wall" ? <GuestWall eventId={event.id} /> : null}

        <section
          hidden={tab !== "party"}
          role="status"
          className={
            won && !isDrawing
              ? "flex flex-col items-center gap-3 rounded-[20px] border border-carbon bg-accent px-5 py-10 text-center"
              : "on-dark flex flex-col items-center gap-3 rounded-[20px] bg-stage px-5 py-10 text-center text-paper"
          }
        >
          {draw && isDrawing ? (
            <>
              <p className="animate-tally text-2xl font-bold">{t.guest.drawing}</p>
              <p>{loc(draw.prizeName)}</p>
            </>
          ) : draw && won ? (
            <>
              <Trophy size={48} aria-hidden />
              <p className="text-4xl font-bold">{t.guest.youWon}</p>
              <p className="text-xl font-bold">{loc(draw.prizeName)}</p>
              <p>{t.guest.claim}</p>
            </>
          ) : draw ? (
            <>
              <p>{loc(draw.prizeName)}</p>
              <h2 className="text-lg font-bold">{t.guest.winnersAre}</h2>
              <ul className="flex flex-col gap-1 text-2xl font-bold">
                {draw.winners.map((winner) => (
                  <li key={winner.id}>{winner.name}</li>
                ))}
              </ul>
            </>
          ) : state?.scene === "draw" && state.prize ? (
            <>
              <p>{t.guest.nextPrize}</p>
              <p className="text-3xl font-bold">{loc(state.prize.name)}</p>
            </>
          ) : state?.scene === "vote" && vote ? (
            <>
              <p className="text-3xl font-bold">{loc(vote.name)}</p>
              {podium.length > 0 ? (
                <ol className="flex flex-col gap-1 text-xl font-bold">
                  {podium.map((entry) => (
                    <li key={entry.photoId}>
                      {entry.rank === 1 ? t.stage.winner : fill(t.stage.place, { n: entry.rank })}: {entry.name}
                    </li>
                  ))}
                </ol>
              ) : vote.status === "OPEN" ? (
                <>
                  <p>{t.contest.voteOpen}</p>
                  <Button variant="accent" className="min-h-14 px-8 text-base" onClick={() => setTab("title")}>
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
            </>
          )}
        </section>

        {tab === "party" && wins.length > 0 && !isDrawing ? (
          <section className="rounded-[18px] border border-carbon p-4">
            <h2 className="mb-2 flex items-center gap-2 font-bold">
              <Gift size={18} aria-hidden />
              {t.guest.myPrizes}
            </h2>
            <ul>
              {wins.map((win) => (
                <li key={win.id}>{loc(win.prizeName)}</li>
              ))}
            </ul>
          </section>
        ) : null}
        <div className="sticky bottom-0 mt-auto bg-paper py-2">
          <ReactionBar onReact={(emoji) => send({ type: "reaction", emoji })} />
        </div>
        {state?.scene === "game" && state.game && guest ? (
          <GameGuest game={state.game} player={player} guestId={guest.id} send={send} />
        ) : null}
        <div className="flex justify-center py-1">
          <RoomStatus status={status} />
        </div>
      </main>
    </div>
  );
}
