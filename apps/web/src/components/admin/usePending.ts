"use client";

import { useEntries } from "@/components/contest/Entries";
import { useSongs } from "@/components/live/SongQueue";
import { useWall } from "@/components/live/Wall";
import { api, useAction } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath, wallPhotoUrl } from "@/lib/live";
import { photoUrl } from "@/lib/photo";

export type PendingKind = "wall" | "song" | "entry";
export interface PendingItem {
  id: string;
  kind: PendingKind;
  title: string;
  detail: string;
  photo: string | null;
}

/** Everything guests sent that waits for a decision, whichever list it belongs to. */
export function usePending(eventId: string) {
  const { t } = useI18n();
  const live = livePath(eventId);
  const contest = `/v1/events/${eventId}/contest`;
  const wall = useWall(eventId, "/all");
  const songs = useSongs(eventId);
  const entries = useEntries(eventId);

  const items: PendingItem[] = [
    ...(wall.data ?? [])
      .filter(({ status }) => status === "PENDING")
      .map((post) => ({
        id: post.id,
        kind: "wall" as const,
        title: post.name,
        detail: post.text || t.admin.sentPhoto,
        photo: post.photoId && wallPhotoUrl(eventId, post.photoId)
      })),
    ...(songs.data ?? [])
      .filter(({ status }) => status === "PENDING")
      .map((song) => ({
        id: song.id,
        kind: "song" as const,
        title: song.title,
        detail: [fill(t.admin.sungBy, { name: song.singer }), song.duet ? t.song.duetTag : ""].filter(Boolean).join(", "),
        photo: null
      })),
    ...(entries.data ?? [])
      .filter(({ status }) => status === "PENDING")
      .map((entry) => ({
        id: entry.id,
        kind: "entry" as const,
        title: entry.name,
        detail: t.admin.sentCostume,
        photo: photoUrl(eventId, entry)
      }))
  ];

  const decide = useAction(
    ({ item: { id, kind }, ok }: { item: PendingItem; ok: boolean }) => {
      if (kind === "wall") return api("PATCH", `${live}/wall/${id}`, { status: ok ? "APPROVED" : "HIDDEN" });
      if (kind === "song") return api("PATCH", `${live}/songs/${id}`, { action: ok ? "APPROVE" : "REJECT" });
      return api("PATCH", `${contest}/entries/${id}`, { status: ok ? "APPROVED" : "REJECTED" });
    },
    [`${live}/wall/all`, `${live}/songs`, `${contest}/entries`, contest]
  );

  const decideBulk = useAction(
    async ({ items: target, ok }: { items: PendingItem[]; ok: boolean }) => {
      const wallIds = target.filter((item) => item.kind === "wall").map((item) => item.id);
      const songIds = target.filter((item) => item.kind === "song").map((item) => item.id);
      const entryIds = target.filter((item) => item.kind === "entry").map((item) => item.id);
      const jobs: Promise<unknown>[] = [];
      if (wallIds.length > 0) {
        jobs.push(api("POST", `${live}/wall/bulk`, { ids: wallIds, status: ok ? "APPROVED" : "HIDDEN" }));
      }
      if (songIds.length > 0) {
        jobs.push(api("POST", `${live}/songs/bulk`, { ids: songIds, action: ok ? "APPROVE" : "REJECT" }));
      }
      if (entryIds.length > 0) {
        jobs.push(api("POST", `${contest}/entries/bulk`, { ids: entryIds, status: ok ? "APPROVED" : "REJECTED" }));
      }
      await Promise.all(jobs);
    },
    [`${live}/wall`, `${live}/wall/all`, `${live}/songs`, `${contest}/entries`, contest]
  );

  return {
    items,
    isReady: Boolean(wall.data && songs.data && entries.data),
    error: wall.error ?? songs.error ?? entries.error,
    refetch: () => void Promise.all([wall.refetch(), songs.refetch(), entries.refetch()]),
    decide,
    decideBulk
  };
}
