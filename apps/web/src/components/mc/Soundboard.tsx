"use client";

import {
  soundSchema,
  type ClientMessage,
  type SfxId,
  type Sound,
  type SoundKind,
  type SoundRef
} from "@tan-party/contracts";
import { Keyboard, Music, Pencil, Plus, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel } from "@/components/ui/Feedback";
import { Input, Segmented, Select } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath, soundUrl } from "@/lib/live";
import { loadClip, playClip, playSfx, SFX, stopAllSfx, type SfxCategory } from "@/lib/sfx";
import { cn } from "@/lib/utils";

const PAD_DOTS: Record<SfxCategory, string> = {
  hype: "bg-warn",
  win: "bg-ok",
  comedy: "bg-carbon",
  alert: "bg-bad"
};
type Output = "stage" | "local";
const soundsSchema = z.array(soundSchema);
const BGM_VOLUME = 0.5;

export function Soundboard({
  eventId,
  bgmId,
  isLive,
  mode = "live",
  hideStop = false,
  compact = false,
  send
}: {
  eventId: string;
  bgmId: string | null;
  isLive: boolean;
  mode?: "live" | "prep";
  hideStop?: boolean;
  compact?: boolean;
  send: (message: ClientMessage) => boolean;
}) {
  const { t } = useI18n();
  const [output, setOutput] = useState<Output>(mode === "prep" ? "local" : "stage");
  const [volume, setVolume] = useState(0.8);
  const [hotkeysEnabled, setHotkeysEnabled] = useState(mode === "live");

  const play = (sfxId: SfxId) => {
    if (output === "local") playSfx(sfxId, volume);
    else send({ type: "soundboard_trigger", sfxId, volume });
  };
  const path = `${livePath(eventId)}/sounds`;
  const sounds = useApi(path, soundsSchema);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Sound | null>(null);
  const [deleting, setDeleting] = useState<Sound | null>(null);
  const remove = useAction(async (sound: Sound) => {
    if (sound.id === bgmId) send({ type: "bgm", soundId: null, volume: 0 });
    await api("DELETE", `${path}/${sound.id}`);
    setDeleting(null);
  }, [path]);
  // Decoded ahead of time, so the first press on this device has no delay
  useEffect(() => {
    if (output !== "local") return;
    for (const sound of sounds.data ?? []) void loadClip(soundUrl(eventId, sound.id)).catch(() => undefined);
  }, [output, sounds.data, eventId]);
  const playCustom = (id: SoundRef) => {
    if (output === "local") playClip(soundUrl(eventId, id), volume);
    else send({ type: "soundboard_trigger", sfxId: id, volume });
  };
  const effects = sounds.data?.filter((sound) => sound.kind === "SFX") ?? [];
  const tracks = sounds.data?.filter((sound) => sound.kind === "BGM") ?? [];

  // Stops both outputs: the MC may have switched while a sound was still playing
  const stop = () => {
    stopAllSfx();
    send({ type: "soundboard_stop" });
  };

  const actions = useRef({ play, stop });
  actions.current = { play, stop };
  useEffect(() => {
    if (mode !== "live" || !hotkeysEnabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector("dialog[open], :popover-open")) return;
      if (
        event.target instanceof Element &&
        event.target.closest("input:not([type=range]), select, textarea, button, a, [contenteditable]")
      ) {
        return;
      }
      if (event.key === "Escape") actions.current.stop();
      const sound = /^[1-8]$/.test(event.key) ? SFX[Number(event.key) - 1] : undefined;
      if (sound) actions.current.play(sound.id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, hotkeysEnabled]);

  return (
    <Panel
      title={t.mc.sounds}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {mode === "live" ? (
            <Button
              variant="quiet"
              aria-pressed={hotkeysEnabled}
              onClick={() => setHotkeysEnabled((on) => !on)}
              className="hidden sm:inline-flex"
            >
              <Keyboard size={16} aria-hidden />
              {hotkeysEnabled ? t.mc.hotkeysOn : t.mc.hotkeysOff}
            </Button>
          ) : null}
          {hideStop ? null : (
            <Button variant="ember" onClick={stop}>
              <Square size={16} aria-hidden />
              {t.mc.stopAll}
            </Button>
          )}
        </div>
      }
    >
      <div className={cn("grid grid-cols-2 gap-2.5", !compact && "sm:grid-cols-4", mode === "live" && !compact && "xl:grid-cols-8")}>
        {SFX.map(({ id, category }, i) => (
          <button
            key={id}
            type="button"
            disabled={output === "stage" && !isLive}
            onClick={() => play(id)}
            aria-keyshortcuts={mode === "live" && hotkeysEnabled ? String(i + 1) : undefined}
            className={cn(
              "flex flex-col items-start justify-between gap-2 rounded-card border border-line-strong bg-paper p-2.5 text-left text-sm font-semibold text-carbon transition-colors hover:bg-wash active:bg-carbon active:text-paper disabled:opacity-50",
              compact ? "min-h-16" : "min-h-20 p-3"
            )}
          >
            <span aria-hidden className="inline-flex items-center gap-1.5 rounded-full border border-line bg-wash px-2 py-0.5 font-mono text-xs text-ink-muted">
              <span className={cn("size-2 rounded-full", PAD_DOTS[category])} />
              {i + 1}
            </span>
            <span className="break-words">{t.sfx[id]}</span>
          </button>
        ))}
      </div>
      {mode === "live" ? <p className="hidden text-sm text-ink-muted sm:block">{t.mc.soundsHint}</p> : null}
      {effects.length > 0 ? (
        <ul className={cn("grid grid-cols-2 gap-2.5", !compact && "sm:grid-cols-4")}>
          {effects.map((sound) => (
            <li key={sound.id} className="flex flex-col gap-1">
              <button
                type="button"
                disabled={output === "stage" && !isLive}
                onClick={() => playCustom(sound.id)}
                className="min-h-20 flex-1 rounded-card border border-line-strong bg-paper p-3 text-left text-sm font-semibold break-words text-carbon transition-colors hover:bg-wash active:bg-carbon active:text-paper disabled:opacity-50"
              >
                {sound.name}
              </button>
              <div className="flex gap-1">
                <Button aria-label={fill(t.sound.edit, { name: sound.name })} className="flex-1" onClick={() => setEditing(sound)}>
                  <Pencil size={16} aria-hidden />
                </Button>
                <Button aria-label={fill(t.sound.delete, { name: sound.name })} className="flex-1" onClick={() => setDeleting(sound)}>
                  <Trash2 size={16} aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {tracks.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold">{t.sound.bgm}</p>
          {tracks.map((track) => (
            <div key={track.id} className="flex items-center gap-2">
              <Button
                variant={mode === "live" && track.id === bgmId ? "primary" : "outline"}
                aria-pressed={mode === "live" ? track.id === bgmId : undefined}
                disabled={mode === "live" && !isLive}
                className="min-w-0 flex-1"
                onClick={() => {
                  if (mode === "prep") playClip(soundUrl(eventId, track.id), volume);
                  else send({ type: "bgm", soundId: track.id === bgmId ? null : track.id, volume: BGM_VOLUME });
                }}
              >
                <Music size={18} aria-hidden />
                <span className="truncate">{track.name}</span>
              </Button>
              <Button aria-label={fill(t.sound.edit, { name: track.name })} className="px-0" onClick={() => setEditing(track)}>
                <Pencil size={16} aria-hidden />
              </Button>
              <Button aria-label={fill(t.sound.delete, { name: track.name })} className="px-0" onClick={() => setDeleting(track)}>
                <Trash2 size={16} aria-hidden />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      <Button className="self-start" onClick={() => setAdding(true)}>
        <Plus size={18} aria-hidden />
        {t.sound.add}
      </Button>
      <ErrorText error={sounds.error} />
      {adding ? <AddSoundDialog path={path} onClose={() => setAdding(false)} /> : null}
      {editing ? <EditSoundDialog path={path} sound={editing} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <ConfirmDialog
          title={fill(t.sound.delete, { name: deleting.name })}
          body={t.sound.deleteBody}
          confirmLabel={t.wall.deleteConfirm}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
      <div className={cn("grid items-end gap-4", mode === "live" && "sm:grid-cols-2")}>
        {mode === "live" ? (
          <Segmented
            label={t.mc.output}
            value={output}
            onChange={setOutput}
            options={[
              { value: "stage", label: t.mc.outputStage },
              { value: "local", label: t.mc.outputLocal }
            ]}
          />
        ) : null}
        <label className="flex min-h-11 flex-col gap-1 text-sm font-bold">
          {t.mc.volume}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            className="h-11 w-full accent-carbon"
          />
        </label>
      </div>
    </Panel>
  );
}

function EditSoundDialog({ path, sound, onClose }: { path: string; sound: Sound; onClose: () => void }) {
  const { t } = useI18n();
  const save = useAction(
    async (form: FormData) => {
      const name = String(form.get("name"));
      await api("PATCH", `${path}/${sound.id}`, {
        name,
        kind: form.get("kind") as SoundKind
      });
      toast(fill(t.sound.updated, { name }));
      onClose();
    },
    [path]
  );
  return (
    <Dialog
      title={fill(t.sound.edit, { name: sound.name })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="edit-sound" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="edit-sound"
        onSubmit={(submit) => {
          submit.preventDefault();
          save.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.sound.name} name="name" defaultValue={sound.name} required maxLength={60} autoComplete="off" />
        <Select
          label={t.sound.kind}
          name="kind"
          defaultValue={sound.kind}
          options={[
            { value: "SFX", label: t.sound.SFX },
            { value: "BGM", label: t.sound.BGM }
          ]}
        />
        <ErrorText error={save.error} />
      </form>
    </Dialog>
  );
}

function AddSoundDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const { t } = useI18n();
  const add = useAction(
    async (form: FormData) => {
      const file = form.get("file");
      if (!(file instanceof File)) return;
      // Browsers report WAV and MP3 under several names; the server checks the bytes
      const type = /\.wav$/i.test(file.name) ? "audio/wav" : "audio/mpeg";
      const query = new URLSearchParams({ name: String(form.get("name")), kind: form.get("kind") as SoundKind });
      await api("POST", `${path}?${query.toString()}`, new Blob([file], { type }));
      onClose();
    },
    [path]
  );
  return (
    <Dialog
      title={t.sound.add}
      onClose={onClose}
      footer={
        <Button type="submit" form="add-sound" variant="primary" isLoading={add.isPending}>
          {t.common.save}
        </Button>
      }
    >
      <form
        id="add-sound"
        onSubmit={(submit) => {
          submit.preventDefault();
          add.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.sound.name} name="name" required maxLength={60} autoComplete="off" />
        <Select
          label={t.sound.kind}
          name="kind"
          options={[
            { value: "SFX", label: t.sound.SFX },
            { value: "BGM", label: t.sound.BGM }
          ]}
        />
        <Input label={t.sound.file} name="file" type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" required className="py-2.5" />
        <ErrorText error={add.error} />
      </form>
    </Dialog>
  );
}
