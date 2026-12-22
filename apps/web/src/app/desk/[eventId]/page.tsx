"use client";

import { guestSchema, type Guest, type PublicEvent } from "@tan-party/contracts";
import { Check, Search, Smartphone } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/AppHeader";
import { CrewGate } from "@/components/CrewGate";
import { PrizeDesk } from "@/components/dashboard/PrizeDesk";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Input, Segmented } from "@/components/ui/Field";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";

const guestListSchema = z.array(guestSchema);
const VISIBLE_LIMIT = 100;
type Filter = "all" | "waiting" | "arrived" | "prizes";

export default function DeskPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return (
    <CrewGate eventId={eventId} roles={["ADMIN", "CHECKIN"]}>
      {(event) => <Desk event={event} />}
    </CrewGate>
  );
}

function Desk({ event }: { event: PublicEvent }) {
  const { t, loc } = useI18n();
  const path = `/v1/events/${event.id}/guests`;
  const guests = useApi(path, guestListSchema);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [resetting, setResetting] = useState<Guest | null>(null);
  const needle = useDeferredValue(query).trim().toLowerCase();

  const checkin = useAction(
    (guest: Guest) => api("PUT", `${path}/${guest.id}/checkin`, { checkedIn: !guest.checkedInAt }),
    [path]
  );
  const reset = useAction(
    async (guest: Guest) => {
      await api("DELETE", `${path}/${guest.id}/device`);
      setResetting(null);
    },
    [path]
  );

  const matches = (guests.data ?? []).filter(
    (guest) =>
      (filter === "all" || (filter === "arrived") === Boolean(guest.checkedInAt)) &&
      [guest.name, guest.code, guest.department].some((value) => value?.toLowerCase().includes(needle))
  );
  const arrived = guests.data?.filter((guest) => guest.checkedInAt).length ?? 0;

  return (
    <div data-theme={event.theme}>
      <AppHeader title={loc(event.name)}>
        <span className="text-sm font-bold">
          {fill(t.mc.checkedIn, { n: arrived, total: guests.data?.length ?? 0 })}
        </span>
        <Link href={`/contest/${event.id}`} className={buttonClass()}>
          {t.contest.entries}
        </Link>
      </AppHeader>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <h2 className="flex items-center gap-2 text-2xl font-bold">
          <Search size={22} aria-hidden />
          {t.desk.title}
        </h2>
        <Input
          label={t.desk.search}
          type="search"
          value={query}
          onChange={(change) => setQuery(change.target.value)}
          autoComplete="off"
        />
        <Segmented
          label={t.desk.title}
          value={filter}
          onChange={setFilter}
          options={(["all", "waiting", "arrived", "prizes"] as const).map((value) => ({ value, label: t.desk[value] }))}
        />
        <ErrorText error={checkin.error} />
        {filter === "prizes" ? (
          <PrizeDesk eventId={event.id} needle={needle} />
        ) : !guests.data ? (
          <QueryGate error={guests.error} onRetry={() => void guests.refetch()} />
        ) : matches.length === 0 ? (
          <p className="p-8 text-center">{t.desk.none}</p>
        ) : (
          <ul className="divide-y divide-carbon/20 rounded-[18px] border border-carbon px-4">
            {matches.slice(0, VISIBLE_LIMIT).map((guest) => (
              <li key={guest.id} className="flex flex-wrap items-center gap-2 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-bold break-words">{guest.name}</p>
                  <p className="text-sm text-ink-muted">
                    {[guest.code, guest.department, guest.tableNo && fill(t.guest.table, { n: guest.tableNo })]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
                {guest.hasDevice ? (
                  <Button onClick={() => setResetting(guest)}>
                    <Smartphone size={18} aria-hidden />
                    {t.desk.resetDevice}
                  </Button>
                ) : null}
                <Button
                  variant={guest.checkedInAt ? "outline" : "accent"}
                  disabled={checkin.isPending}
                  onClick={() => checkin.mutate(guest)}
                >
                  {guest.checkedInAt ? null : <Check size={18} aria-hidden />}
                  {guest.checkedInAt ? t.desk.undo : t.desk.checkin}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {filter !== "prizes" && matches.length > VISIBLE_LIMIT ? (
          <p className="text-center text-sm">{fill(t.desk.more, { n: VISIBLE_LIMIT })}</p>
        ) : null}
      </main>
      {resetting ? (
        <ConfirmDialog
          title={fill(t.desk.resetTitle, { name: resetting.name })}
          body={fill(t.desk.resetBody, { name: resetting.name })}
          confirmLabel={t.desk.resetDevice}
          isLoading={reset.isPending}
          error={reset.error}
          onConfirm={() => reset.mutate(resetting)}
          onClose={() => setResetting(null)}
        />
      ) : null}
    </div>
  );
}
