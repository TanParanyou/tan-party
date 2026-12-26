"use client";

import {
  backdropSchema,
  type BackdropItem,
  type BackdropPreset,
  type ClientMessage,
  type StageBackdrop
} from "@tan-party/contracts";
import { Check, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { StagePresetVisual } from "@/components/stage/StageBackdropLayer";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel } from "@/components/ui/Feedback";
import { Input } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { backdropFileUrl, livePath } from "@/lib/live";
import { cn } from "@/lib/utils";

const backdropsSchema = z.array(backdropSchema);
const BUILTIN_PRESETS: BackdropPreset[] = ["aurora", "spotlight", "particles", "grid"];
type Filter = "all" | "preset" | "IMAGE" | "VIDEO" | "YOUTUBE";

const DEFAULT_DIM = 40;
const DEFAULT_BLUR = 0;

function stripExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, "").trim().slice(0, 80) || "Backdrop";
}

export function BackdropPanel({
  eventId,
  backdrop,
  isLive,
  mode = "live",
  send
}: {
  eventId: string;
  backdrop: StageBackdrop | null;
  isLive: boolean;
  mode?: "live" | "prep";
  send: (message: ClientMessage) => boolean;
}) {
  const { t } = useI18n();
  const path = `${livePath(eventId)}/backdrops`;
  const list = useApi(path, backdropsSchema);
  const [filter, setFilter] = useState<Filter>("all");
  const [addingYt, setAddingYt] = useState(false);
  const [ytName, setYtName] = useState("");
  const [ytUrl, setYtUrl] = useState("");
  const [editing, setEditing] = useState<BackdropItem | null>(null);
  const [deleting, setDeleting] = useState<BackdropItem | null>(null);
  const [dim, setDim] = useState(backdrop?.dim ?? DEFAULT_DIM);
  const [blur, setBlur] = useState(backdrop?.blur ?? DEFAULT_BLUR);
  const throttleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (backdrop) {
      setDim(backdrop.dim);
      setBlur(backdrop.blur);
    }
  }, [backdrop?.dim, backdrop?.blur, backdrop?.mode, backdrop?.itemId, backdrop?.preset, backdrop]);

  useEffect(() => {
    return () => {
      if (throttleRef.current) clearTimeout(throttleRef.current);
    };
  }, []);

  const upload = useAction(
    async (files: File[]) => {
      for (const file of files) {
        const name = stripExtension(file.name);
        const query = new URLSearchParams({ name });
        const type =
          file.type ||
          (/\.webm$/i.test(file.name)
            ? "video/webm"
            : /\.mp4$/i.test(file.name)
              ? "video/mp4"
              : /\.png$/i.test(file.name)
                ? "image/png"
                : /\.webp$/i.test(file.name)
                  ? "image/webp"
                  : "image/jpeg");
        await api("POST", `${path}?${query.toString()}`, new Blob([file], { type }));
      }
      toast(fill(t.backdrop.uploaded, { n: files.length }));
    },
    [path]
  );

  const addYoutube = useAction(async () => {
    await api("POST", `${path}/youtube`, { name: ytName.trim(), url: ytUrl.trim() });
    toast(fill(t.backdrop.added, { name: ytName.trim() }));
    setYtName("");
    setYtUrl("");
    setAddingYt(false);
  }, [path]);

  const remove = useAction(
    async (item: BackdropItem) => {
      await api("DELETE", `${path}/${item.id}`);
      if (backdrop?.itemId === item.id) send({ type: "backdrop_set", backdrop: null });
      setDeleting(null);
      toast(t.backdrop.deleted);
    },
    [path]
  );

  const pushBackdrop = (next: StageBackdrop) => {
    if (!send({ type: "backdrop_set", backdrop: next })) return;
    send({ type: "blackout", active: false });
    toast(fill(t.backdrop.pushed, { name: next.name }));
  };

  const updateScrim = (nextDim: number, nextBlur: number, immediate = false) => {
    setDim(nextDim);
    setBlur(nextBlur);
    if (!backdrop) return;
    const apply = () => send({ type: "backdrop_set", backdrop: { ...backdrop, dim: nextDim, blur: nextBlur } });
    if (immediate) {
      if (throttleRef.current) clearTimeout(throttleRef.current);
      apply();
      return;
    }
    if (throttleRef.current) return;
    throttleRef.current = setTimeout(() => {
      throttleRef.current = null;
      apply();
    }, 100);
  };

  const customItems = list.data ?? [];
  const counts = {
    all: BUILTIN_PRESETS.length + customItems.length,
    preset: BUILTIN_PRESETS.length,
    IMAGE: customItems.filter((item) => item.kind === "IMAGE").length,
    VIDEO: customItems.filter((item) => item.kind === "VIDEO").length,
    YOUTUBE: customItems.filter((item) => item.kind === "YOUTUBE").length
  };
  const showPresets = filter === "all" || filter === "preset";
  const shownCustom = customItems.filter((item) => filter === "all" || item.kind === filter);

  return (
    <Panel title={t.backdrop.title}>
      <p className="-mt-1 text-xs text-ink-muted">{mode === "prep" ? t.backdrop.prepHint : t.backdrop.hint}</p>

      <div className="flex flex-wrap items-center gap-1.5">
        <label className="inline-flex min-h-(--ctl) cursor-pointer items-center gap-1.5 rounded-full bg-carbon px-3.5 text-xs font-semibold text-paper hover:opacity-90">
          <Plus size={16} aria-hidden />
          {upload.isPending ? t.common.loading : t.backdrop.addMedia}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            multiple
            disabled={upload.isPending}
            className="hidden"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              if (files.length > 0) upload.mutate(files);
              event.target.value = "";
            }}
          />
        </label>
        <Button onClick={() => setAddingYt((open) => !open)}>
          <Plus size={16} aria-hidden />
          {t.backdrop.addYoutube}
        </Button>
        {mode === "live" ? (
          <Button
            variant="quiet"
            disabled={!isLive || !backdrop}
            onClick={() => {
              if (send({ type: "backdrop_set", backdrop: null })) toast(t.backdrop.cleared);
            }}
          >
            {t.backdrop.clear}
          </Button>
        ) : null}
      </div>

      {addingYt ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            addYoutube.mutate(undefined);
          }}
          className="flex flex-col gap-2 rounded-card border border-line bg-wash p-3"
        >
          <Input
            label={t.backdrop.name}
            value={ytName}
            onChange={(event) => setYtName(event.target.value)}
            required
            maxLength={80}
            autoComplete="off"
          />
          <Input
            label={t.backdrop.youtubeUrl}
            value={ytUrl}
            onChange={(event) => setYtUrl(event.target.value)}
            required
            maxLength={300}
            autoComplete="off"
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setAddingYt(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="primary" isLoading={addYoutube.isPending}>
              {t.common.save}
            </Button>
          </div>
          <ErrorText error={addYoutube.error} />
        </form>
      ) : null}

      <ErrorText error={list.error ?? upload.error ?? remove.error} />

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(["all", "preset", "IMAGE", "VIDEO", "YOUTUBE"] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={cn(
              "min-h-8 shrink-0 rounded-full border px-3 text-xs font-semibold whitespace-nowrap",
              filter === key
                ? "border-carbon bg-carbon text-paper"
                : "border-line bg-wash text-ink-muted hover:text-carbon"
            )}
          >
            {fill(t.backdrop[`filter_${key}`], { n: counts[key] })}
          </button>
        ))}
      </div>

      <div
        className={cn(
          "grid",
          mode === "prep"
            ? "grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
            : "max-h-[26rem] grid-cols-2 gap-2.5 overflow-y-auto pr-0.5"
        )}
      >
        {showPresets
          ? BUILTIN_PRESETS.map((preset) => {
              const isActive = mode === "live" && backdrop?.mode === "preset" && backdrop.preset === preset;
              const label = t.backdrop[`preset_${preset}`];
              return (
                <article
                  key={`preset-${preset}`}
                  className={cn(
                    "flex flex-col overflow-hidden rounded-card border",
                    isActive ? "border-live bg-wash" : "border-line bg-paper"
                  )}
                >
                  <div className="live on-dark relative aspect-video w-full overflow-hidden bg-stage">
                    <StagePresetVisual preset={preset} count={8} />
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-stage/80 px-2 py-0.5 text-xs font-medium text-paper">
                      {t.backdrop.kind_preset}
                    </span>
                    {mode === "live" && isActive ? (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-live px-2 py-0.5 text-xs font-semibold text-carbon">
                        {t.backdrop.onAir}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-2">
                    <p className="truncate text-xs font-semibold">{label}</p>
                    {mode === "live" ? (
                      <Button
                        variant={isActive ? "accent" : "primary"}
                        disabled={!isLive}
                        className="mt-auto min-h-9 px-2 text-xs"
                        onClick={() =>
                          pushBackdrop({
                            mode: "preset",
                            preset,
                            itemId: null,
                            videoId: null,
                            name: label,
                            dim,
                            blur
                          })
                        }
                      >
                        {isActive ? <Check size={14} aria-hidden /> : <Send size={14} aria-hidden />}
                        {isActive ? t.backdrop.showing : t.backdrop.push}
                      </Button>
                    ) : null}
                  </div>
                </article>
              );
            })
          : null}

        {!showPresets && shownCustom.length === 0 ? (
          <p className="col-span-full py-6 text-center text-sm text-ink-muted">{t.backdrop.emptyCustom}</p>
        ) : null}

        {shownCustom.map((item) => {
          const backdropMode = item.kind === "IMAGE" ? "image" : item.kind === "VIDEO" ? "video" : "youtube";
          const isActive = mode === "live" && backdrop?.mode === backdropMode && backdrop.itemId === item.id;
          return (
            <article
              key={item.id}
              className={cn(
                "flex flex-col overflow-hidden rounded-card border",
                isActive ? "border-live bg-wash" : "border-line bg-paper"
              )}
            >
              <div className="relative aspect-video w-full overflow-hidden bg-stage">
                {item.kind === "IMAGE" ? (
                  <img src={backdropFileUrl(eventId, item.id)} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : item.kind === "VIDEO" ? (
                  <video
                    src={backdropFileUrl(eventId, item.id)}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                ) : item.videoId ? (
                  <img
                    src={`https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : null}
                <span className="absolute top-1.5 left-1.5 rounded-full bg-stage/80 px-2 py-0.5 text-xs font-medium text-paper">
                  {t.backdrop[`kind_${item.kind}`]}
                </span>
                {mode === "live" && isActive ? (
                  <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-live px-2 py-0.5 text-xs font-semibold text-carbon">
                    {t.backdrop.onAir}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-2">
                <div className="flex items-center justify-between gap-1">
                  <p className="min-w-0 flex-1 truncate text-xs font-semibold">{item.name}</p>
                  <button
                    type="button"
                    aria-label={fill(t.backdrop.editTitle, { name: item.name })}
                    onClick={() => setEditing(item)}
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-mist hover:text-carbon"
                  >
                    <Pencil size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={fill(t.backdrop.deleteTitle, { name: item.name })}
                    onClick={() => setDeleting(item)}
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-mist hover:text-bad"
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                </div>
                {mode === "live" ? (
                  <Button
                    variant={isActive ? "accent" : "primary"}
                    disabled={!isLive}
                    className="mt-auto min-h-9 px-2 text-xs"
                    onClick={() =>
                      pushBackdrop({
                        mode: backdropMode,
                        preset: "none",
                        itemId: item.id,
                        videoId: item.videoId,
                        name: item.name,
                        dim,
                        blur
                      })
                    }
                  >
                    {isActive ? <Check size={14} aria-hidden /> : <Send size={14} aria-hidden />}
                    {isActive ? t.backdrop.showing : t.backdrop.push}
                  </Button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      {mode === "live" ? (
        <div className="flex flex-col gap-2.5 border-t border-line pt-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
            <span className="flex items-center justify-between">
              <span>{t.backdrop.dim}</span>
              <span className="font-mono text-carbon tabular-nums">{dim}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={dim}
              onChange={(event) => updateScrim(Number(event.target.value), blur)}
              onMouseUp={(event) => updateScrim(Number(event.currentTarget.value), blur, true)}
              onTouchEnd={(event) => updateScrim(Number(event.currentTarget.value), blur, true)}
              className="h-9 w-full accent-carbon"
            />
          </label>
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-ink-muted">
              <span className="flex items-center justify-between">
                <span>{t.backdrop.blur}</span>
                <span className="font-mono text-carbon tabular-nums">{blur}px</span>
              </span>
              <input
                type="range"
                min={0}
                max={20}
                step={1}
                value={blur}
                onChange={(event) => updateScrim(dim, Number(event.target.value))}
                onMouseUp={(event) => updateScrim(dim, Number(event.currentTarget.value), true)}
                onTouchEnd={(event) => updateScrim(dim, Number(event.currentTarget.value), true)}
                className="h-9 w-full accent-carbon"
              />
            </label>
            <Button onClick={() => updateScrim(DEFAULT_DIM, DEFAULT_BLUR, true)}>{t.backdrop.reset}</Button>
          </div>
        </div>
      ) : null}

      {editing ? (
        <EditBackdropDialog
          path={path}
          item={editing}
          onRenamed={(name) => {
            if (mode === "live" && isLive && backdrop?.itemId === editing.id) {
              send({ type: "backdrop_set", backdrop: { ...backdrop, name } });
            }
          }}
          onClose={() => setEditing(null)}
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title={fill(t.backdrop.deleteTitle, { name: deleting.name })}
          body={t.backdrop.deleteBody}
          confirmLabel={t.wall.deleteConfirm}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </Panel>
  );
}

function EditBackdropDialog({
  path,
  item,
  onRenamed,
  onClose
}: {
  path: string;
  item: BackdropItem;
  onRenamed: (name: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const save = useAction(
    async (form: FormData) => {
      const name = String(form.get("name")).trim();
      if (!name) return;
      await api("PATCH", `${path}/${item.id}`, { name });
      onRenamed(name);
      toast(fill(t.backdrop.updated, { name }));
      onClose();
    },
    [path]
  );

  return (
    <Dialog
      title={fill(t.backdrop.editTitle, { name: item.name })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="edit-backdrop" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="edit-backdrop"
        onSubmit={(submit) => {
          submit.preventDefault();
          save.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.backdrop.name} name="name" defaultValue={item.name} required maxLength={80} autoComplete="off" />
        <ErrorText error={save.error} />
      </form>
    </Dialog>
  );
}
