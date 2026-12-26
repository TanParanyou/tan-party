"use client";

import { songSchema, type Song, type SongAction } from "@tan-party/contracts";
import { ArrowUpToLine, Check, Play, ThumbsUp, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";
import { SongAdd } from "./SongAdd";

const listSchema = z.array(songSchema);

/** Read once; the room then sends every change (see useRoom). */
export function useSongs(eventId: string) {
  return useApi(`${livePath(eventId)}/songs`, listSchema);
}

export function GuestSongs({ eventId, guestName }: { eventId: string; guestName: string }) {
  const { t } = useI18n();
  const path = `${livePath(eventId)}/songs`;
  const songs = useSongs(eventId);
  const visible = songs.data?.filter((song) => song.status !== "PENDING" || song.mine);
  const queryClient = useQueryClient();
  // The thumb reacts at once; the refresh after the request corrects it if the server disagrees
  const vote = useAction((id: string) => {
    queryClient.setQueryData<Song[]>([path], (all) =>
      all?.map((song) =>
        song.id === id ? { ...song, voted: !song.voted, votes: song.votes + (song.voted ? -1 : 1) } : song
      )
    );
    return api("POST", `${path}/${id}/vote`);
  }, [path]);
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-card border border-line bg-wash p-4">
        <h2 className="text-base font-semibold">{t.song.requestTitle}</h2>
        <SongAdd eventId={eventId} forGuest singerName={guestName} />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">{t.song.queue}</h2>
        <ErrorText error={vote.error} />
        {!visible ? (
          <QueryGate error={songs.error} onRetry={() => void songs.refetch()} />
        ) : visible.length === 0 ? (
          <p className="rounded-card border border-dashed border-line-strong bg-wash px-4 py-8 text-center text-sm text-ink-muted">
            {t.song.empty}
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-card border border-line">
            {visible.map((song) => (
              <li key={song.id} className="flex items-center justify-between gap-3 p-3">
                <SongLabel song={song} />
                {song.status === "QUEUED" ? (
                  <Button
                    variant={song.voted ? "primary" : "outline"}
                    aria-pressed={song.voted}
                    aria-label={fill(t.song.upvote, { title: song.title })}
                    className="shrink-0"
                    disabled={vote.isPending}
                    onClick={() => vote.mutate(song.id)}
                  >
                    <ThumbsUp size={18} aria-hidden />
                    <span className="tabular-nums">{song.votes}</span>
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SongLabel({ song }: { song: Song }) {
  const { t } = useI18n();
  return (
    <div className="min-w-0">
      <p className="font-semibold break-words">{song.title}</p>
      <p className="text-sm">
        {[song.singer, song.duet ? t.song.duetTag : "", t.song[song.status]].filter(Boolean).join(", ")}
      </p>
    </div>
  );
}

export function SongPanel({ eventId, canAdd }: { eventId: string; canAdd: boolean }) {
  const { t } = useI18n();
  const path = `${livePath(eventId)}/songs`;
  const songs = useSongs(eventId);
  const [confirmRejectAll, setConfirmRejectAll] = useState(false);
  const update = useAction(
    ({ id, action }: { id: string; action: SongAction }) => api("PATCH", `${path}/${id}`, { action }),
    [path]
  );
  const bulk = useAction(
    ({ ids, action }: { ids: string[]; action: "APPROVE" | "REJECT" }) => api("POST", `${path}/bulk`, { ids, action }),
    [path]
  );
  const pendingIds = (songs.data ?? []).filter((song) => song.status === "PENDING").map((song) => song.id);
  const act = (id: string, action: SongAction, label: string, Icon: typeof Check) => (
    <Button disabled={update.isPending || bulk.isPending} onClick={() => update.mutate({ id, action })}>
      <Icon size={18} aria-hidden />
      {label}
    </Button>
  );
  return (
    <Panel title={t.song.queue}>
      {pendingIds.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            disabled={bulk.isPending}
            onClick={() => bulk.mutate({ ids: pendingIds, action: "APPROVE" })}
          >
            <Check size={16} aria-hidden />
            {fill(t.admin.approveAll, { n: pendingIds.length })}
          </Button>
          <Button disabled={bulk.isPending} onClick={() => setConfirmRejectAll(true)}>
            <X size={16} aria-hidden />
            {t.admin.rejectAll}
          </Button>
        </div>
      ) : null}
      <ErrorText error={update.error ?? bulk.error} />
      {!songs.data ? (
        <QueryGate error={songs.error} onRetry={() => void songs.refetch()} />
      ) : songs.data.length === 0 ? (
        <p className="text-sm">{t.song.empty}</p>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line">
          {songs.data.map((song) => (
            <li key={song.id} className="flex flex-col gap-2 p-3">
              <SongLabel song={song} />
              <div className="flex flex-wrap items-center gap-2">
                {song.status === "PENDING" ? (
                  <>
                    {act(song.id, "APPROVE", t.contest.approve, Check)}
                    {act(song.id, "REJECT", t.contest.reject, X)}
                  </>
                ) : song.status === "PLAYING" ? (
                  act(song.id, "DONE", t.song.finish, Check)
                ) : (
                  <>
                    {act(song.id, "PLAY", t.song.play, Play)}
                    {act(song.id, "TOP", t.song.top, ArrowUpToLine)}
                    {act(song.id, "REJECT", t.song.remove, X)}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canAdd ? (
        <details>
          <summary className="min-h-11 cursor-pointer py-2 font-bold">{t.song.requestTitle}</summary>
          <SongAdd eventId={eventId} forGuest={false} />
        </details>
      ) : null}
      {confirmRejectAll ? (
        <ConfirmDialog
          title={fill(t.admin.rejectAllTitle, { n: pendingIds.length })}
          body={t.admin.rejectAllBody}
          confirmLabel={t.admin.rejectAll}
          isLoading={bulk.isPending}
          error={bulk.error}
          onConfirm={() =>
            bulk.mutate(
              { ids: pendingIds, action: "REJECT" },
              { onSuccess: () => setConfirmRejectAll(false) }
            )
          }
          onClose={() => setConfirmRejectAll(false)}
        />
      ) : null}
    </Panel>
  );
}
