"use client";

import { wallPostSchema, type WallPost, type WallStatus } from "@tan-party/contracts";
import { Check, EyeOff, Send, Trash2 } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { z } from "zod";
import { PhotoPicker } from "@/components/contest/PhotoPicker";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { SearchInput } from "@/components/ui/Table";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath, wallPhotoUrl } from "@/lib/live";

const listSchema = z.array(wallPostSchema);

/** Read once; the room then sends every change (see useRoom). */
export function useWall(eventId: string, scope: "" | "/all", enabled = true) {
  return useApi(`${livePath(eventId)}/wall${scope}`, listSchema, { enabled });
}

export function PostCard({ eventId, post }: { eventId: string; post: WallPost }) {
  const { t } = useI18n();
  return (
    <>
      {post.photoId ? (
        <img
          src={wallPhotoUrl(eventId, post.photoId)}
          loading="lazy"
          alt={fill(t.wall.photoBy, { name: post.name })}
          className="max-h-[1000px] min-h-0 w-full flex-1 bg-mist object-cover"
        />
      ) : null}
      <div className="px-[0.8em] py-[0.5em]">
        {post.text ? <p className="line-clamp-4 font-bold break-words">{post.text}</p> : null}
        <p className="truncate text-[0.8em]">{post.name}</p>
      </div>
    </>
  );
}

export function GuestWall({ eventId, isActive }: { eventId: string; isActive: boolean }) {
  const { t } = useI18n();
  const base = `${livePath(eventId)}/wall`;
  const posts = useWall(eventId, "", isActive);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const send = useAction(async () => {
    if (photo) await api("POST", `${base}/photo?text=${encodeURIComponent(text.trim())}`, photo);
    else await api("POST", base, { text });
    setText("");
    setPhoto(null);
    toast(t.wall.sent);
  });

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(submit) => {
          submit.preventDefault();
          send.mutate(undefined);
        }}
        className="flex flex-col gap-3 rounded-card border border-line bg-wash p-4"
      >
        <label className="flex flex-col gap-1.5 font-semibold">
          {t.wall.message}
          <textarea
            value={text}
            maxLength={200}
            rows={2}
            placeholder={t.wall.invite}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-card border border-line-strong bg-paper p-3 text-base font-normal pointer-fine:text-sm"
          />
        </label>
        <PhotoPicker photo={photo} onPick={setPhoto} />
        <ErrorText error={send.error} />
        <Button type="submit" variant="primary" disabled={!photo && !text.trim()} isLoading={send.isPending}>
          <Send size={18} aria-hidden />
          {t.wall.send}
        </Button>
      </form>
      {!posts.data ? (
        <QueryGate error={posts.error} onRetry={() => void posts.refetch()} />
      ) : (
        <ul className="flex flex-col gap-3">
          {posts.data.map((post) => (
            <li key={post.id} className="overflow-hidden rounded-card border border-line">
              <PostCard eventId={eventId} post={post} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function WallPanel({ eventId, hidden, hidePanic = false }: { eventId: string; hidden: boolean; hidePanic?: boolean }) {
  const { t } = useI18n();
  const base = `${livePath(eventId)}/wall`;
  const posts = useWall(eventId, "/all");
  const [filter, setFilter] = useState<"ALL" | WallStatus>("ALL");
  const [query, setQuery] = useState("");
  const needle = useDeferredValue(query).trim().toLowerCase();
  const [deleting, setDeleting] = useState<WallPost | null>(null);
  const paths = [base, `${base}/all`];
  const panic = useAction((next: boolean) => api("POST", `${base}/panic`, { hidden: next }));
  const review = useAction(
    ({ id, status }: { id: string; status: "APPROVED" | "HIDDEN" }) => api("PATCH", `${base}/${id}`, { status }),
    paths
  );
  const bulk = useAction(
    ({ ids, status }: { ids: string[]; status: "APPROVED" | "HIDDEN" }) => api("POST", `${base}/bulk`, { ids, status }),
    paths
  );
  const remove = useAction(async (id: string) => {
    await api("DELETE", `${base}/${id}`);
    setDeleting(null);
  }, paths);

  const allPosts = posts.data ?? [];
  const pendingIds = allPosts.filter((post) => post.status === "PENDING").map((post) => post.id);
  const shown = [...allPosts]
    .filter(
      (post) =>
        (filter === "ALL" || post.status === filter) &&
        (!needle || post.name.toLowerCase().includes(needle) || post.text.toLowerCase().includes(needle))
    )
    .sort((a, b) => Number(b.status === "PENDING") - Number(a.status === "PENDING"));

  return (
    <Panel
      title={t.wall.title}
      action={
        hidePanic ? undefined : (
          <Button variant={hidden ? "primary" : "ember"} isLoading={panic.isPending} onClick={() => panic.mutate(!hidden)}>
            {panic.isPending ? null : <EyeOff size={18} aria-hidden />}
            {hidden ? t.wall.restore : t.wall.panic}
          </Button>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput label={t.wall.search} value={query} onChange={setQuery} />
        <div className="max-w-full overflow-x-auto">
          <Segmented
            label={t.admin.filter}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: t.admin.all },
              { value: "PENDING", label: pendingIds.length > 0 ? `${t.wall.PENDING} (${pendingIds.length})` : t.wall.PENDING },
              { value: "APPROVED", label: t.wall.APPROVED },
              { value: "HIDDEN", label: t.wall.HIDDEN }
            ]}
          />
        </div>
        {pendingIds.length > 0 ? (
          <Button
            variant="primary"
            disabled={bulk.isPending}
            onClick={() => bulk.mutate({ ids: pendingIds, status: "APPROVED" })}
          >
            <Check size={16} aria-hidden />
            {fill(t.admin.approveAll, { n: pendingIds.length })}
          </Button>
        ) : null}
      </div>
      <ErrorText error={panic.error ?? review.error ?? bulk.error} />
      {!posts.data ? (
        <QueryGate error={posts.error} onRetry={() => void posts.refetch()} />
      ) : shown.length === 0 ? (
        <p className="text-sm">{t.wall.empty}</p>
      ) : (
        <ul className="grid max-h-[70dvh] grid-cols-2 gap-3 overflow-y-auto p-0.5">
          {/* Waiting posts first: they are what needs a decision */}
          {shown.map((post) => (
              <li key={post.id} className="flex flex-col overflow-hidden rounded-card border border-line">
                <PostCard eventId={eventId} post={post} />
                <div className="mt-auto flex flex-wrap items-center gap-2 p-2">
                  <span className="w-full text-sm">{t.wall[post.status]}</span>
                  {post.status !== "APPROVED" ? (
                    <Button variant="primary" onClick={() => review.mutate({ id: post.id, status: "APPROVED" })}>
                      <Check size={18} aria-hidden />
                      {t.contest.approve}
                    </Button>
                  ) : null}
                  {post.status !== "HIDDEN" ? (
                    <Button onClick={() => review.mutate({ id: post.id, status: "HIDDEN" })}>
                      {t.contest.hide}
                    </Button>
                  ) : null}
                  <Button aria-label={fill(t.wall.delete, { name: post.name })} className="px-0" onClick={() => setDeleting(post)}>
                    <Trash2 size={18} aria-hidden />
                  </Button>
                </div>
              </li>
            ))}
        </ul>
      )}
      {deleting ? (
        <ConfirmDialog
          title={fill(t.wall.delete, { name: deleting.name })}
          body={t.wall.deleteBody}
          confirmLabel={t.wall.deleteConfirm}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </Panel>
  );
}
