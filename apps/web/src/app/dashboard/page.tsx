"use client";

import { can, eventSummarySchema, publicEventSchema, type EventRole } from "@tan-party/contracts";
import { LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/AppHeader";
import { PageHead } from "@/components/admin/PageHead";
import { useSignOut } from "@/components/admin/useSignOut";
import { EventFields, readEventForm } from "@/components/EventFields";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { Cell, EmptyState, Pager, Row, SearchInput, Table, usePages } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { api, useAction, useApi } from "@/lib/api";
import { eventStatus, formatDay, type EventStatus } from "@/lib/event-status";
import { useI18n } from "@/lib/i18n";
import { useLoginRedirect } from "@/lib/use-login-redirect";

const EVENTS = "/v1/events";
const eventListSchema = z.array(eventSummarySchema);
const TONES = { rehearsal: "warn", today: "ok", upcoming: "ok", past: "neutral", noDate: "neutral" } as const;
const FILTERS = ["all", "upcoming", "past", "rehearsal"] as const;
type Filter = (typeof FILTERS)[number];

/** Today still counts as coming up; an event without a date shows only under "all". */
const inFilter = (status: EventStatus, filter: Filter) =>
  filter === "all" || status === filter || (filter === "upcoming" && status === "today");

const homeForRole = (eventId: string, role: EventRole) =>
  can(role, "event:view_admin")
    ? `/dashboard/${eventId}`
    : can(role, "stage:control")
      ? `/mc/${eventId}`
      : can(role, "wall:moderate")
        ? `/contest/${eventId}`
        : `/desk/${eventId}`;

export default function DashboardPage() {
  const { t, loc, locale } = useI18n();
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const needle = useDeferredValue(query).trim().toLowerCase();
  const events = useApi(EVENTS, eventListSchema);
  const signOut = useSignOut();
  useLoginRedirect(events.error);

  const create = useAction(async (form: FormData) => {
    const event = publicEventSchema.parse(await api("POST", EVENTS, readEventForm(form)));
    setIsCreating(false);
    router.push(`/dashboard/${event.id}`);
  }, [EVENTS]);

  const matches = (events.data ?? []).filter(
    (event) =>
      inFilter(eventStatus(event), filter) &&
      [event.name.th, event.name.en, event.code].some((text) => text.toLowerCase().includes(needle))
  );
  const { rows, pager } = usePages(matches);
  const createButton = (
    <Button variant="primary" onClick={() => setIsCreating(true)}>
      <Plus size={18} aria-hidden />
      {t.dashboard.create}
    </Button>
  );

  return (
    <>
      <AppHeader>
        <Button variant="quiet" onClick={() => signOut.mutate(undefined)} isLoading={signOut.isPending}>
          {signOut.isPending ? null : <LogOut size={18} aria-hidden />}
          {t.login.signOut}
        </Button>
      </AppHeader>
      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-8">
        <ErrorText error={signOut.error} />
        <PageHead title={t.admin.allEvents}>{createButton}</PageHead>
        {!events.data ? (
          <QueryGate error={events.error} onRetry={() => void events.refetch()} />
        ) : events.data.length === 0 ? (
          <EmptyState title={t.dashboard.empty}>{createButton}</EmptyState>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <SearchInput label={t.admin.searchEvents} value={query} onChange={setQuery} />
              <div className="w-full overflow-x-auto sm:w-auto">
                <Segmented
                  label={t.admin.filter}
                  value={filter}
                  onChange={setFilter}
                  options={FILTERS.map((value) => ({ value, label: t.admin[value] }))}
                />
              </div>
            </div>
            {rows.length === 0 ? (
              <EmptyState title={t.admin.noMatch}>
                <Button
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  {t.admin.clearFilter}
                </Button>
              </EmptyState>
            ) : (
              <Table head={[t.admin.eventName, t.common.eventCode, t.admin.eventDate, t.admin.checkins, t.admin.status]}>
                {rows.map((event) => {
                  const status = eventStatus(event);
                  return (
                    <Row key={event.id}>
                      <Cell wide>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={homeForRole(event.id, event.myRole)}
                            className="inline-flex min-h-(--ctl) items-center font-semibold break-words underline decoration-line-strong underline-offset-4"
                          >
                            {loc(event.name)}
                          </Link>
                          {event.myRole !== "OWNER" ? <Tag>{t.roles[event.myRole]}</Tag> : null}
                        </div>
                      </Cell>
                      <Cell>
                        <span className="font-mono">{event.code}</span>
                      </Cell>
                      <Cell className="text-ink-muted">
                        {event.eventDate ? formatDay(event.eventDate, locale) : t.admin.noDate}
                      </Cell>
                      <Cell label={t.admin.checkins}>
                        <span className="font-mono">
                          {event.checkedInCount}/{event.guestCount}
                        </span>
                      </Cell>
                      <Cell>
                        {status === "noDate" ? null : <Tag tone={TONES[status]}>{t.admin[status]}</Tag>}
                      </Cell>
                    </Row>
                  );
                })}
              </Table>
            )}
            <Pager {...pager} />
          </>
        )}
      </main>
      {isCreating ? (
        <Dialog
          title={t.dashboard.create}
          onClose={() => setIsCreating(false)}
          footer={
            <Button type="submit" form="create-event" variant="primary" isLoading={create.isPending}>
              {t.dashboard.create}
            </Button>
          }
        >
          <form
            id="create-event"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate(new FormData(event.currentTarget));
            }}
            className="flex flex-col gap-4 pb-2"
          >
            <EventFields />
            <ErrorText error={create.error} />
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
