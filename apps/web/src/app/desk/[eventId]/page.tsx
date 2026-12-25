"use client";

import type { Guest, PublicEvent } from "@tan-party/contracts";
import { Check, Plus, Search, Smartphone } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { AddGuestDialog } from "@/components/admin/AddGuestDialog";
import { ResetDeviceDialog } from "@/components/admin/ResetDeviceDialog";
import { StaffBar } from "@/components/admin/StaffBar";
import { matchesGuest, useGuests } from "@/components/admin/useGuests";
import { CrewGate } from "@/components/CrewGate";
import { PrizeDesk } from "@/components/dashboard/PrizeDesk";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Input, Segmented, Select } from "@/components/ui/Field";
import { fill, useI18n } from "@/lib/i18n";

const VISIBLE_LIMIT = 100;
type Filter = "all" | "waiting" | "arrived" | "prizes";

export default function DeskPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return (
    <CrewGate eventId={eventId} roles={["ADMIN", "CHECKIN"]}>
      {(event, role) => <Desk event={event} role={role} />}
    </CrewGate>
  );
}

function Desk({ event, role }: { event: PublicEvent; role: "ADMIN" | "MC" | "MODERATOR" | "CHECKIN" | "GUEST" }) {
  const { t, loc } = useI18n();
  const { guests, checkin, reset } = useGuests(event.id);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [department, setDepartment] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [resetting, setResetting] = useState<Guest | null>(null);
  const needle = useDeferredValue(query).trim().toLowerCase();

  const departments = useMemo(
    () => [...new Set((guests.data ?? []).flatMap((guest) => guest.department ?? []))].sort((a, b) => a.localeCompare(b)),
    [guests.data]
  );

  const matches = (guests.data ?? []).filter(
    (guest) =>
      (filter === "all" || (filter === "arrived") === Boolean(guest.checkedInAt)) &&
      (!department || guest.department === department) &&
      matchesGuest(guest, needle)
  );
  const arrived = guests.data?.filter((guest) => guest.checkedInAt).length ?? 0;

  return (
    <>
      <AppHeader title={loc(event.name)}>
        <StaffBar event={event} role={role} />
        <span className="text-sm font-bold">
          {fill(t.mc.checkedIn, { n: arrived, total: guests.data?.length ?? 0 })}
        </span>
        <Link href={`/contest/${event.id}`} className={buttonClass()}>
          {t.contest.entries}
        </Link>
      </AppHeader>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Search size={22} aria-hidden />
            {t.desk.title}
          </h2>
          <Button variant="primary" onClick={() => setIsAdding(true)}>
            <Plus size={18} aria-hidden />
            {t.desk.addWalkIn}
          </Button>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="min-w-48 flex-1">
            <Input
              label={t.desk.search}
              type="search"
              value={query}
              onChange={(change) => setQuery(change.target.value)}
              autoComplete="off"
            />
          </div>
          {departments.length > 0 && filter !== "prizes" ? (
            <div className="w-full self-end sm:w-48">
              <Select
                label={t.admin.department}
                hideLabel
                value={department}
                onChange={(change) => setDepartment(change.target.value)}
                options={[
                  { value: "", label: t.admin.allDepartments },
                  ...departments.map((value) => ({ value, label: value }))
                ]}
              />
            </div>
          ) : null}
        </div>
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
          <ul className="divide-y divide-line rounded-card border border-line px-4">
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
      {isAdding ? <AddGuestDialog eventId={event.id} defaultCheckedIn onClose={() => setIsAdding(false)} /> : null}
      {resetting ? (
        <ResetDeviceDialog guest={resetting} reset={reset} onClose={() => setResetting(null)} />
      ) : null}
    </>
  );
}
