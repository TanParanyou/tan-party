"use client";

import { contestEntrySchema, type ContestEntry, type EntryStatus, type PublicEvent } from "@tan-party/contracts";
import { Check, EyeOff, Plus, X } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/AppHeader";
import { CrewGate } from "@/components/CrewGate";
import { SongPanel } from "@/components/live/SongQueue";
import { WallPanel } from "@/components/live/Wall";
import { EntryPhoto } from "@/components/contest/EntryPhoto";
import { PhotoPicker } from "@/components/contest/PhotoPicker";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Input } from "@/components/ui/Field";
import { api, useAction, useApi } from "@/lib/api";
import { useRoom } from "@/lib/use-room";
import { fill, useI18n } from "@/lib/i18n";

const entryListSchema = z.array(contestEntrySchema);
const POLL_MS = 10_000;
const REVIEW_ORDER: Record<EntryStatus, number> = { PENDING: 0, APPROVED: 1, REJECTED: 2 };

export default function ContestPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return (
    <CrewGate eventId={eventId} roles={["ADMIN", "MC", "MODERATOR", "CHECKIN"]}>
      {(event, role) =>
        role === "CHECKIN" ? <Entries event={event} canReview={false} /> : <Moderation event={event} />
      }
    </CrewGate>
  );
}

function Moderation({ event }: { event: PublicEvent }) {
  const { t } = useI18n();
  // Keeps the wall and song lists current, and knows whether the wall is hidden
  const { state } = useRoom(event.id, "console");
  return (
    <>
      <Entries event={event} canReview />
      <div data-theme={event.theme} className="mx-auto grid max-w-6xl items-start gap-6 px-4 pb-8 lg:grid-cols-2">
        <section aria-label={t.wall.title}>
          <WallPanel eventId={event.id} hidden={state?.wallHidden ?? false} />
        </section>
        <SongPanel eventId={event.id} canAdd={false} />
      </div>
    </>
  );
}

function Entries({ event, canReview }: { event: PublicEvent; canReview: boolean }) {
  const { t, loc } = useI18n();
  const base = `/v1/events/${event.id}/contest`;
  const path = `${base}/entries`;
  const entries = useApi(path, entryListSchema, { refetchInterval: POLL_MS });
  const [isAdding, setIsAdding] = useState(false);
  const [hiding, setHiding] = useState<ContestEntry | null>(null);
  const review = useAction(
    async ({ id, status }: { id: string; status: "APPROVED" | "REJECTED" }) => {
      await api("PATCH", `${path}/${id}`, { status });
      setHiding(null);
    },
    [path, base]
  );
  const sorted = entries.data && [...entries.data].sort((a, b) => REVIEW_ORDER[a.status] - REVIEW_ORDER[b.status]);
  const pending = sorted?.filter((entry) => entry.status === "PENDING").length ?? 0;

  return (
    <div data-theme={event.theme}>
      <AppHeader title={loc(event.name)} />
      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">{t.contest.entries}</h2>
            <p role="status" className="text-sm font-bold">
              {fill(t.contest.pendingCount, { n: pending })}
            </p>
          </div>
          <Button variant="primary" onClick={() => setIsAdding(true)}>
            <Plus size={18} aria-hidden />
            {t.contest.addEntry}
          </Button>
        </div>
        {hiding ? null : <ErrorText error={review.error} />}
        {!sorted ? (
          <QueryGate error={entries.error} onRetry={() => void entries.refetch()} />
        ) : sorted.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-carbon p-8 text-center">{t.contest.noEntries}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {sorted.map((entry) => (
              <li key={entry.id} className="flex flex-col overflow-hidden rounded-[18px] border border-carbon">
                <EntryPhoto eventId={event.id} entry={entry} className={entry.status === "REJECTED" ? "opacity-40" : ""} />
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <p className="font-bold break-words">{entry.name}</p>
                  <p className="text-sm">{t.contest[entry.status]}</p>
                  {canReview ? (
                    <div className="mt-auto flex flex-wrap gap-2">
                      {entry.status === "APPROVED" ? (
                        <Button onClick={() => setHiding(entry)}>
                          <EyeOff size={18} aria-hidden />
                          {t.contest.hide}
                        </Button>
                      ) : (
                        <Button
                          variant="accent"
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
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      {isAdding ? <AddEntryDialog path={path} base={base} onClose={() => setIsAdding(false)} /> : null}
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
    </div>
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
