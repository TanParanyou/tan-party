"use client";

import { contestEntrySchema, type ContestEntry, type EntryStatus } from "@tan-party/contracts";
import { Check, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { EntryPhoto } from "@/components/contest/EntryPhoto";
import { PhotoPicker } from "@/components/contest/PhotoPicker";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Input, Segmented } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";

const entryListSchema = z.array(contestEntrySchema);
/** For the check-in desk, which has no live connection. */
const POLL_MS = 10_000;
const REVIEW_ORDER: Record<EntryStatus, number> = { PENDING: 0, APPROVED: 1, REJECTED: 2 };
const TONES = { PENDING: "warn", APPROVED: "ok", REJECTED: "neutral" } as const;
type Filter = EntryStatus | "ALL";

export function useEntries(eventId: string) {
  return useApi(`/v1/events/${eventId}/contest/entries`, entryListSchema, { refetchInterval: POLL_MS });
}

export function Entries({ eventId, canReview }: { eventId: string; canReview: boolean }) {
  const { t } = useI18n();
  const base = `/v1/events/${eventId}/contest`;
  const path = `${base}/entries`;
  const entries = useEntries(eventId);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [isAdding, setIsAdding] = useState(false);
  const [editing, setEditing] = useState<ContestEntry | null>(null);
  const [deleting, setDeleting] = useState<ContestEntry | null>(null);
  const [hiding, setHiding] = useState<ContestEntry | null>(null);
  const review = useAction(
    async ({ id, status }: { id: string; status: "APPROVED" | "REJECTED" }) => {
      await api("PATCH", `${path}/${id}`, { status });
      setHiding(null);
    },
    [path, base]
  );
  const bulk = useAction(
    ({ ids, status }: { ids: string[]; status: "APPROVED" | "REJECTED" }) =>
      api("POST", `${path}/bulk`, { ids, status }),
    [path, base]
  );
  const remove = useAction(
    async (entry: ContestEntry) => {
      await api("DELETE", `${path}/${entry.id}`);
      setDeleting(null);
    },
    [path, base]
  );
  const sorted = entries.data && [...entries.data].sort((a, b) => REVIEW_ORDER[a.status] - REVIEW_ORDER[b.status]);
  const pendingIds = sorted?.filter((entry) => entry.status === "PENDING").map((entry) => entry.id) ?? [];
  const pending = pendingIds.length;
  const shown = sorted?.filter((entry) => filter === "ALL" || entry.status === filter);

  return (
    <>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">{t.contest.entries}</h1>
          <div className="flex flex-wrap gap-2">
            {canReview && pendingIds.length > 0 ? (
              <Button
                disabled={bulk.isPending}
                onClick={() => bulk.mutate({ ids: pendingIds, status: "APPROVED" })}
              >
                <Check size={16} aria-hidden />
                {fill(t.admin.approveAll, { n: pendingIds.length })}
              </Button>
            ) : null}
            <Button variant="primary" onClick={() => setIsAdding(true)}>
              <Plus size={18} aria-hidden />
              {t.contest.addEntry}
            </Button>
          </div>
        </div>
        <div className="flex max-w-full overflow-x-auto">
          <Segmented
            label={t.admin.filter}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: t.admin.all },
              { value: "PENDING", label: pending > 0 ? `${t.contest.PENDING} ${pending}` : t.contest.PENDING },
              { value: "APPROVED", label: t.contest.APPROVED },
              { value: "REJECTED", label: t.contest.REJECTED }
            ]}
          />
        </div>
        {hiding ? null : <ErrorText error={review.error ?? bulk.error} />}
        {!shown ? (
          <QueryGate error={entries.error} onRetry={() => void entries.refetch()} />
        ) : shown.length === 0 ? (
          <EmptyState title={t.contest.noEntries} />
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {shown.map((entry) => (
              <li key={entry.id} className="flex flex-col overflow-hidden rounded-card border border-line">
                <EntryPhoto eventId={eventId} entry={entry} className={entry.status === "REJECTED" ? "opacity-40" : ""} />
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <p className="font-bold break-words">{entry.name}</p>
                  <Tag tone={TONES[entry.status]} className="self-start">
                    {t.contest[entry.status]}
                  </Tag>
                  {canReview ? (
                    <div className="mt-auto flex flex-wrap gap-2">
                      {entry.status === "APPROVED" ? (
                        <Button onClick={() => setHiding(entry)}>
                          <EyeOff size={18} aria-hidden />
                          {t.contest.hide}
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          disabled={review.isPending}
                          onClick={() => review.mutate({ id: entry.id, status: "APPROVED" })}
                        >
                          <Check size={18} aria-hidden />
                          {t.contest.approve}
                        </Button>
                      )}
                      {entry.status === "PENDING" ? (
                        <Button
                          disabled={review.isPending}
                          onClick={() => review.mutate({ id: entry.id, status: "REJECTED" })}
                        >
                          <X size={18} aria-hidden />
                          {t.contest.reject}
                        </Button>
                      ) : null}
                      <Button
                        aria-label={fill(t.contest.editEntry, { name: entry.name })}
                        className="px-0"
                        onClick={() => setEditing(entry)}
                      >
                        <Pencil size={16} aria-hidden />
                      </Button>
                      <Button
                        aria-label={fill(t.contest.deleteEntry, { name: entry.name })}
                        className="px-0"
                        onClick={() => setDeleting(entry)}
                      >
                        <Trash2 size={16} aria-hidden />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {isAdding ? <AddEntryDialog path={path} base={base} onClose={() => setIsAdding(false)} /> : null}
      {editing ? <EditEntryDialog path={path} base={base} entry={editing} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <ConfirmDialog
          title={fill(t.contest.deleteEntry, { name: deleting.name })}
          body={t.contest.deleteEntryBody}
          confirmLabel={t.draw.delete}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
      {hiding ? (
        <ConfirmDialog
          title={fill(t.contest.hideTitle, { name: hiding.name })}
          body={t.contest.hideBody}
          confirmLabel={t.contest.hide}
          isLoading={review.isPending}
          error={review.error}
          onConfirm={() => review.mutate({ id: hiding.id, status: "REJECTED" })}
          onClose={() => setHiding(null)}
        />
      ) : null}
    </>
  );
}

function EditEntryDialog({
  path,
  base,
  entry,
  onClose
}: {
  path: string;
  base: string;
  entry: ContestEntry;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const save = useAction(
    async (name: string) => {
      await api("PATCH", `${path}/${entry.id}`, { name });
      toast(fill(t.contest.entryUpdated, { name }));
      onClose();
    },
    [path, base]
  );
  return (
    <Dialog
      title={fill(t.contest.editEntry, { name: entry.name })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="edit-entry" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="edit-entry"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(String(new FormData(event.currentTarget).get("name")));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.contest.entryName} name="name" defaultValue={entry.name} required maxLength={120} autoComplete="off" />
        <ErrorText error={save.error} />
      </form>
    </Dialog>
  );
}

function AddEntryDialog({ path, base, onClose }: { path: string; base: string; onClose: () => void }) {
  const { t } = useI18n();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const add = useAction(
    async (name: string) => {
      await api("POST", `${path}?name=${encodeURIComponent(name)}`, photo);
      onClose();
    },
    [path, base]
  );
  return (
    <Dialog
      title={t.contest.addEntry}
      onClose={onClose}
      footer={
        <Button type="submit" form="add-entry" variant="primary" disabled={!photo} isLoading={add.isPending}>
          {t.contest.upload}
        </Button>
      }
    >
      <form
        id="add-entry"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate(String(new FormData(event.currentTarget).get("name")));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.contest.entryName} name="name" required maxLength={120} autoComplete="off" />
        <PhotoPicker photo={photo} onPick={setPhoto} />
        <ErrorText error={add.error} />
      </form>
    </Dialog>
  );
}
