"use client";

import type { Guest } from "@tan-party/contracts";
import { Plus, Smartphone, Upload, UserCheck } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { AddGuestDialog } from "@/components/admin/AddGuestDialog";
import { useEvent } from "@/components/admin/EventContext";
import { ImportDialog } from "@/components/admin/ImportDialog";
import { PageHead } from "@/components/admin/PageHead";
import { ResetDeviceDialog } from "@/components/admin/ResetDeviceDialog";
import { matchesGuest, useGuests } from "@/components/admin/useGuests";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Segmented, Select } from "@/components/ui/Field";
import { Cell, EmptyState, Pager, Row, SearchInput, Table, usePages } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { fill, useI18n } from "@/lib/i18n";

const FILTERS = ["all", "waiting", "arrived"] as const;
type Filter = (typeof FILTERS)[number];

export default function GuestsPage() {
  const { t } = useI18n();
  const { event, path, room } = useEvent();
  const { guests, checkin, reset } = useGuests(event.id, room.stats?.checkedIn);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [department, setDepartment] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [resetting, setResetting] = useState<Guest | null>(null);
  const needle = useDeferredValue(query).trim().toLowerCase();

  const list = guests.data ?? [];
  const departments = useMemo(
    () => [...new Set((guests.data ?? []).flatMap((guest) => guest.department ?? []))].sort((a, b) => a.localeCompare(b)),
    [guests.data]
  );
  const { rows, pager } = usePages(
    list.filter(
      (guest) =>
        (filter === "all" || (filter === "arrived") === Boolean(guest.checkedInAt)) &&
        (!department || guest.department === department) &&
        matchesGuest(guest, needle)
    )
  );
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
  const importButton = (
    <Button variant="primary" onClick={() => setIsImporting(true)}>
      <Upload size={18} aria-hidden />
      {t.event.import}
    </Button>
  );

  return (
    <>
      <PageHead
        title={t.admin.guests}
        hint={
          guests.data
            ? fill(t.admin.arrivedOf, { n: list.filter((guest) => guest.checkedInAt).length, total: list.length })
            : null
        }
      >
        <Link href={`/desk/${event.id}`} className={buttonClass()}>
          <UserCheck size={18} aria-hidden />
          {t.event.openDesk}
        </Link>
        <Button onClick={() => setIsAdding(true)}>
          <Plus size={18} aria-hidden />
          {t.admin.addGuest}
        </Button>
        {importButton}
      </PageHead>
      <ErrorText error={checkin.error} />
      {!guests.data ? (
        <QueryGate error={guests.error} onRetry={() => void guests.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title={t.admin.noGuests}>{importButton}</EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput label={t.desk.search} value={query} onChange={setQuery} />
            <div className="w-full sm:w-auto">
              <Segmented
                label={t.admin.filter}
                value={filter}
                onChange={setFilter}
                options={FILTERS.map((value) => ({ value, label: t.desk[value] }))}
              />
            </div>
            {departments.length > 0 ? (
              <div className="w-full sm:w-auto">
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
          {rows.length === 0 ? (
            <EmptyState title={t.desk.none}>
              <Button
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                  setDepartment("");
                }}
              >
                {t.admin.clearFilter}
              </Button>
            </EmptyState>
          ) : (
            <Table
              head={[t.admin.name, t.admin.code, t.admin.department, t.admin.table, t.admin.status, <Hidden key="actions">{t.admin.actions}</Hidden>]}
            >
              {/* On a phone the row's pseudo element breaks the line right after the action */}
              {rows.map((guest) => (
                <Row key={guest.id} className="max-md:after:order-1 max-md:after:basis-full">
                  <Cell className="font-semibold break-words max-md:min-w-0 max-md:flex-1">
                    {guest.name}
                  </Cell>
                  <Cell className="font-mono max-md:order-2">{guest.code}</Cell>
                  <Cell className="text-ink-muted max-md:order-2">{guest.department}</Cell>
                  <Cell className="max-md:order-2" {...(guest.tableNo ? { label: t.admin.table } : {})}>{guest.tableNo}</Cell>
                  <Cell className="max-md:order-2">
                    {guest.checkedInAt ? (
                      <Tag tone="ok">
                        {fill(t.admin.arrivedAt, { time: time.format(new Date(guest.checkedInAt)) })}
                      </Tag>
                    ) : (
                      <Tag>{t.desk.waiting}</Tag>
                    )}
                  </Cell>
                  <Cell>
                    <span className="inline-flex flex-wrap justify-end gap-2">
                      {guest.hasDevice ? (
                        <Button
                          variant="quiet"
                          className="px-0"
                          aria-label={fill(t.desk.resetTitle, { name: guest.name })}
                          title={t.desk.resetDevice}
                          onClick={() => setResetting(guest)}
                        >
                          <Smartphone size={18} aria-hidden />
                        </Button>
                      ) : null}
                      <Button
                        variant={guest.checkedInAt ? "quiet" : "outline"}
                        disabled={checkin.isPending}
                        onClick={() => checkin.mutate(guest)}
                      >
                        {guest.checkedInAt ? t.desk.undo : t.desk.checkin}
                        <Hidden> {guest.name}</Hidden>
                      </Button>
                    </span>
                  </Cell>
                </Row>
              ))}
            </Table>
          )}
          <Pager {...pager} />
        </>
      )}
      {isAdding ? <AddGuestDialog eventId={event.id} onClose={() => setIsAdding(false)} /> : null}
      {isImporting ? <ImportDialog path={path} onClose={() => setIsImporting(false)} /> : null}
      {resetting ? <ResetDeviceDialog guest={resetting} reset={reset} onClose={() => setResetting(null)} /> : null}
    </>
  );
}

function Hidden({ children }: { children: React.ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
