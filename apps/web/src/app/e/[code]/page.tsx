"use client";

import {
  eventAccessSchema,
  guestSearchResultSchema,
  publicEventSchema,
  type DrawResult,
  type EventAccess,
  type GuestSearchResult,
  type JoinEventInput,
  type PublicEvent
} from "@tan-party/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Megaphone, X } from "lucide-react";
import { useParams } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/AppHeader";
import { contestPaths, GuestContest } from "@/components/contest/GuestContest";
import { GameGuest } from "@/components/game/GameGuest";
import { GuestNav, type GuestTab } from "@/components/guest/GuestNav";
import { PartyHome } from "@/components/guest/PartyHome";
import { WinDialog } from "@/components/guest/WinDialog";
import { useActiveAnnouncement } from "@/components/live/Announcement";
import { ReactionBar } from "@/components/live/Reactions";
import { GuestSongs } from "@/components/live/SongQueue";
import { GuestWall } from "@/components/live/Wall";
import { EventLogo } from "@/components/EventLogo";
import { RoomStatus } from "@/components/RoomStatus";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Input } from "@/components/ui/Field";
import { Tag } from "@/components/ui/Tag";
import { api, ApiError, useAction, useApi } from "@/lib/api";
import { formatDay } from "@/lib/event-status";
import { fill, useI18n } from "@/lib/i18n";
import { useRoom } from "@/lib/use-room";
import { useWakeLock } from "@/lib/use-wake-lock";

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
  const { t, loc, locale } = useI18n();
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
    <div>
      <AppHeader />
      <section className="border-b border-line bg-wash px-4 py-6">
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 text-center">
          <EventLogo event={event} className="max-h-16 max-w-[65%] object-contain" />
          <h1 className="text-2xl font-semibold break-words">{loc(event.name)}</h1>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {event.eventDate ? <Tag>{formatDay(event.eventDate, locale)}</Tag> : null}
            <Tag className="font-mono tracking-wider">{event.code}</Tag>
          </div>
        </div>
      </section>
      <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-6">
        {byName ? (
          <section className="flex flex-col gap-3">
            <Input
              label={t.guest.findName}
              type="search"
              autoComplete="off"
              value={query}
              onChange={(change) => setQuery(change.target.value)}
            />
            {results.data && results.data.length > 0 ? (
              <ul className="overflow-hidden rounded-card border border-line bg-paper">
                {results.data.map((guest) => (
                  <li key={guest.id} className="border-b border-line last:border-0">
                    <button
                      type="button"
                      onClick={() => {
                        join.reset();
                        setPicked(guest);
                      }}
                      className="flex min-h-14 w-full flex-col justify-center px-4 py-2 text-left hover:bg-mist"
                    >
                      <span className="font-semibold">{guest.name}</span>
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
            <Input label={t.guest.enterCode} name="code" autoComplete="off" required maxLength={40} />
            <Button type="submit" variant="primary" isLoading={join.isPending}>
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
            className="flex flex-col gap-3 rounded-card border border-line bg-wash p-4"
          >
            <h2 className="font-semibold">{t.guest.openTitle}</h2>
            <Input label={t.guest.openName} name="name" autoComplete="name" required maxLength={120} />
            <Button type="submit" variant="primary" isLoading={join.isPending}>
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
          variant="primary"
          isLoading={join.isPending}
          error={join.error}
          onConfirm={() => join.mutate({ mode: "NAME", guestId: picked.id })}
          onClose={() => setPicked(null)}
        />
      ) : null}
    </div>
  );
}

function GuestHome({ access }: { access: EventAccess }) {
  const { event, guest, wins } = access;
  const { t, loc } = useI18n();
  const { status, state, isDrawing, revealed, player, points, send } = useRoom(event.id, "guest");
  const { refetch } = useMe(event.id);
  const announcement = useActiveAnnouncement(state?.announcement);
  const [dismissedAnnouncementId, setDismissedAnnouncementId] = useState<string | null>(null);
  useWakeLock();
  const draw = state?.scene === "draw" ? state.draw : null;
  const place = draw?.winners.findIndex((winner) => winner.guestId === guest?.id) ?? -1;
  const won = place >= 0 && place < revealed;

  // Refetch only when this guest's own prizes may have changed, not on every draw for every phone
  const affected = place >= 0 || wins.length > 0;
  const drawId = isDrawing ? null : draw?.id;
  useEffect(() => {
    if (drawId && affected) void refetch();
  }, [drawId, affected, refetch]);

  // Only a draw watched live celebrates; reopening the page later shows the quiet card instead
  const [celebrating, setCelebrating] = useState<DrawResult | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const isLive = Number.isFinite(revealed);
  const wonId = won && isLive ? draw?.id : undefined;
  useEffect(() => {
    if (wonId) setCelebrating(drawRef.current);
  }, [wonId]);

  // The room says when a category opens, closes or is announced; the ballot itself comes from the API
  const [tab, setTab] = useState<GuestTab>("party");
  const queryClient = useQueryClient();
  const vote = state?.vote;
  const voteKey = vote ? `${vote.categoryId}${vote.status}` : null;
  useEffect(() => {
    if (voteKey) void queryClient.invalidateQueries({ queryKey: [contestPaths(event.id).base] });
  }, [voteKey, queryClient, event.id]);

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader title={loc(event.name)} />
      {announcement && announcement.id !== dismissedAnnouncementId ? (
        <div
          role="status"
          className="flex items-center gap-2 border-b border-line-strong bg-carbon px-4 py-2.5 text-sm font-medium text-paper"
        >
          <Megaphone size={18} aria-hidden className="shrink-0" />
          <p className="min-w-0 flex-1 break-words">{announcement.text}</p>
          <button
            type="button"
            aria-label={t.common.close}
            onClick={() => setDismissedAnnouncementId(announcement.id)}
            className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-paper/15"
          >
            <X size={16} aria-hidden />
          </button>
        </div>
      ) : null}
      {status === "live" ? null : (
        <div className="sticky top-15 z-10 flex justify-center border-b border-line bg-paper py-2">
          <RoomStatus status={status} />
        </div>
      )}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-4 pb-24">
        {tab === "party" ? (
          <>
            <EventLogo event={event} className="mx-auto max-h-16 max-w-[60%] object-contain" />
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 text-xl font-semibold break-words">
                {fill(t.guest.greeting, { name: guest?.name ?? "" })}
              </p>
              {guest?.tableNo ? <Tag tone="ok">{fill(t.guest.table, { n: guest.tableNo })}</Tag> : null}
            </div>
            <PartyHome
              access={access}
              state={state}
              revealed={revealed}
              points={points}
              onTab={setTab}
            />
            <div className="sticky bottom-16 mt-auto bg-paper py-2">
              <ReactionBar onReact={(emoji) => send({ type: "reaction", emoji })} />
            </div>
          </>
        ) : isDrawing ? (
          <Button variant="primary" className="w-full" onClick={() => setTab("party")}>
            <Gift size={20} aria-hidden />
            {t.guest.watchDraw}
          </Button>
        ) : null}
        {tab === "title" ? <GuestContest eventId={event.id} /> : null}
        {tab === "song" ? <GuestSongs eventId={event.id} guestName={guest?.name ?? ""} /> : null}
        {/* Kept in place, so a half-written message survives a look at another tab */}
        <div hidden={tab !== "wall"}>
          <GuestWall eventId={event.id} isActive={tab === "wall"} />
        </div>
      </main>
      <GuestNav tab={tab} onChange={setTab} alert={isDrawing ? "party" : vote?.status === "OPEN" ? "title" : null} />
      {state?.scene === "game" && state.game && guest ? (
        <GameGuest
          key={state.game.id}
          game={state.game}
          theme={event.theme}
          player={player}
          points={points}
          guestId={guest.id}
          send={send}
        />
      ) : null}
      {celebrating ? (
        <WinDialog eventId={event.id} theme={event.theme} draw={celebrating} onClose={() => setCelebrating(null)} />
      ) : null}
    </div>
  );
}
