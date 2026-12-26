"use client";

import { can, type Guest } from "@tan-party/contracts";
import { Download, Pencil, Plus, Smartphone, Trash2, Upload, UserCheck } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { AddGuestDialog, EditGuestDialog } from "@/components/admin/AddGuestDialog";
import { useEvent } from "@/components/admin/EventContext";
import { ImportDialog } from "@/components/admin/ImportDialog";
import { PageHead } from "@/components/admin/PageHead";
import { ResetDeviceDialog } from "@/components/admin/ResetDeviceDialog";
import { matchesGuest, useGuests } from "@/components/admin/useGuests";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Segmented, Select } from "@/components/ui/Field";
import { Cell, EmptyState, Pager, Row, SearchInput, Table, usePages } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { toast } from "@/components/ui/Toast";
import { download, toCsv } from "@/lib/export";
import { fill, useI18n } from "@/lib/i18n";

const FILTERS = ["all", "waiting", "arrived"] as const;
type Filter = (typeof FILTERS)[number];

export default function GuestsPage() {
  const { t } = useI18n();
  const { event, path, room } = useEvent();
  const { guests, checkin, reset, remove, bulk } = useGuests(event.id, room.stats?.checkedIn);
  const canDelete = can(event.myRole, "guests:delete");
  const canEdit = can(event.myRole, "guests:update");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [department, setDepartment] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [editing, setEditing] = useState<Guest | null>(null);
  const [deleting, setDeleting] = useState<Guest | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [resetting, setResetting] = useState<Guest | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const needle = useDeferredValue(query).trim().toLowerCase();

  const list = guests.data ?? [];
  const departments = useMemo(
    () => [...new Set((guests.data ?? []).flatMap((guest) => guest.department ?? []))].sort((a, b) => a.localeCompare(b)),
    [guests.data]
  );
  const filtered = list.filter(
    (guest) =>
      (filter === "all" || (filter === "arrived") === Boolean(guest.checkedInAt)) &&
      (!department || guest.department === department) &&
      matchesGuest(guest, needle)
  );
  const { rows, pager } = usePages(filtered);

  // Clear selection whenever filters or page change so hidden rows are never acted upon silently
  useEffect(() => {
    setSelectedIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, [needle, filter, department, pager.page]);

  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
  const visibleIds = rows.map((guest) => guest.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      if (allVisibleSelected) return new Set();
      return new Set([...prev, ...visibleIds]);
    });
  };
  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exportCsv = () => {
    download(
      `guests-${event.code}.csv`,
      toCsv([
        [t.admin.name, t.admin.code, t.admin.department, t.admin.table, t.admin.status, t.admin.checkinTime],
        ...filtered.map((guest) => [
          guest.name,
          guest.code ?? "",
          guest.department ?? "",
          guest.tableNo ?? "",
          guest.checkedInAt ? t.desk.arrived : t.desk.waiting,
          guest.checkedInAt ? new Date(guest.checkedInAt).toISOString() : ""
        ])
      ])
    );
  };

  const runBulk = (action: "CHECKIN" | "UNDO_CHECKIN" | "DELETE") => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    bulk.mutate(
      { action, ids },
      {
        onSuccess: ({ affected, skipped }) => {
          setSelectedIds(new Set());
          setConfirmBulkDelete(false);
          toast(
            skipped > 0
              ? fill(t.admin.bulkDoneSkipped, { n: affected, skipped })
              : fill(t.admin.bulkDone, { n: affected })
          );
        }
      }
    );
  };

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
        <Button disabled={filtered.length === 0} onClick={exportCsv}>
          <Download size={18} aria-hidden />
          {t.summary.csv}
        </Button>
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
      <ErrorText error={checkin.error ?? bulk.error} />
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
          {selectedIds.size > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-card border border-line-strong bg-wash px-4 py-2.5">
              <p role="status" className="mr-auto font-semibold">
                {fill(t.admin.selectedCount, { n: selectedIds.size })}
              </p>
              <Button disabled={bulk.isPending} onClick={() => runBulk("CHECKIN")}>
                {t.admin.bulkCheckin}
              </Button>
              <Button disabled={bulk.isPending} onClick={() => runBulk("UNDO_CHECKIN")}>
                {t.admin.bulkUndoCheckin}
              </Button>
              {canDelete ? (
                <Button variant="ember" disabled={bulk.isPending} onClick={() => setConfirmBulkDelete(true)}>
                  <Trash2 size={16} aria-hidden />
                  {t.admin.bulkDelete}
                </Button>
              ) : null}
              <Button variant="quiet" onClick={() => setSelectedIds(new Set())}>
                {t.admin.clearSelection}
              </Button>
            </div>
          ) : null}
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
              head={[
                <label key="select" className="inline-flex min-h-11 cursor-pointer items-center justify-center">
                  <span className="sr-only">{t.admin.selectAll}</span>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="size-4 accent-carbon"
                  />
                </label>,
                t.admin.name,
                t.admin.code,
                t.admin.department,
                t.admin.table,
                t.admin.status,
                <Hidden key="actions">{t.admin.actions}</Hidden>
              ]}
            >
              {/* On a phone the row's pseudo element breaks the line right after the action */}
              {rows.map((guest) => (
                <Row key={guest.id} className="max-md:after:order-1 max-md:after:basis-full">
                  <Cell className="w-10">
                    <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                      <span className="sr-only">{fill(t.admin.selectOne, { name: guest.name })}</span>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(guest.id)}
                        onChange={() => toggleOne(guest.id)}
                        className="size-4 accent-carbon"
                      />
                    </label>
                  </Cell>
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
                    <span className="inline-flex flex-wrap justify-end gap-1">
                      {canEdit ? (
                        <Button
                          variant="quiet"
                          className="px-0"
                          aria-label={fill(t.admin.editGuestTitle, { name: guest.name })}
                          title={t.admin.edit}
                          onClick={() => setEditing(guest)}
                        >
                          <Pencil size={16} aria-hidden />
                        </Button>
                      ) : null}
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
                      {canDelete ? (
                        <Button
                          variant="quiet"
                          className="px-0"
                          aria-label={fill(t.admin.deleteGuestTitle, { name: guest.name })}
                          title={t.draw.delete}
                          onClick={() => setDeleting(guest)}
                        >
                          <Trash2 size={16} aria-hidden />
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
      {editing ? <EditGuestDialog eventId={event.id} guest={editing} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <ConfirmDialog
          title={fill(t.admin.deleteGuestTitle, { name: deleting.name })}
          body={t.admin.deleteGuestBody}
          confirmLabel={t.draw.delete}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() =>
            remove.mutate(deleting, {
              onSuccess: () => {
                setDeleting(null);
                toast(fill(t.admin.guestDeleted, { name: deleting.name }));
              }
            })
          }
          onClose={() => setDeleting(null)}
        />
      ) : null}
      {confirmBulkDelete ? (
        <ConfirmDialog
          title={fill(t.admin.bulkDeleteTitle, { n: selectedIds.size })}
          body={t.admin.bulkDeleteBody}
          confirmLabel={t.admin.bulkDelete}
          isLoading={bulk.isPending}
          error={bulk.error}
          onConfirm={() => runBulk("DELETE")}
          onClose={() => setConfirmBulkDelete(false)}
        />
      ) : null}
      {isImporting ? <ImportDialog path={path} onClose={() => setIsImporting(false)} /> : null}
      {resetting ? <ResetDeviceDialog guest={resetting} reset={reset} onClose={() => setResetting(null)} /> : null}
    </>
  );
}

function Hidden({ children }: { children: React.ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
