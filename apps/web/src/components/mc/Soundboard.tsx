"use client";

import {
  soundSchema,
  type ClientMessage,
  type SfxId,
  type Sound,
  type SoundKind,
  type SoundRef
} from "@tan-party/contracts";
import { Music, Plus, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel } from "@/components/ui/Feedback";
import { Input, Segmented, Select } from "@/components/ui/Field";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath, soundUrl } from "@/lib/live";
import { loadClip, playClip, playSfx, SFX, stopAllSfx, type SfxCategory } from "@/lib/sfx";
import { cn } from "@/lib/utils";

const PAD_COLORS: Record<SfxCategory, string> = {
  hype: "bg-sunburst",
  win: "bg-mint",
  comedy: "bg-lavender",
  alert: "bg-ember"
};
type Output = "stage" | "local";
const soundsSchema = z.array(soundSchema);
const BGM_VOLUME = 0.5;

export function Soundboard({
  eventId,
  bgmId,
  isLive,
  send
}: {
  eventId: string;
  bgmId: string | null;
  isLive: boolean;
  send: (message: ClientMessage) => boolean;
}) {
  const { t } = useI18n();
  const [output, setOutput] = useState<Output>("stage");
  const [volume, setVolume] = useState(0.8);

  const play = (sfxId: SfxId) => {
    if (output === "local") playSfx(sfxId, volume);
    else send({ type: "soundboard_trigger", sfxId, volume });
  };
  const path = `${livePath(eventId)}/sounds`;
  const sounds = useApi(path, soundsSchema);
  const [adding, setAdding] = useState(false);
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
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest("input:not([type=range]), select, textarea, dialog")) {
        return;
      }
      if (event.key === "Escape") actions.current.stop();
      const sound = /^[1-8]$/.test(event.key) ? SFX[Number(event.key) - 1] : undefined;
      if (sound) actions.current.play(sound.id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Panel
      title={t.mc.sounds}
      action={
        <Button variant="ember" onClick={stop}>
          <Square size={16} aria-hidden />
          {t.mc.stopAll}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SFX.map(({ id, category }, i) => (
          <button
            key={id}
            type="button"
            disabled={output === "stage" && !isLive}
            onClick={() => play(id)}
            aria-keyshortcuts={String(i + 1)}
            className={cn(
              "live flex min-h-20 flex-col items-start justify-between gap-1 rounded-card border border-line p-3 text-left text-sm font-bold active:bg-carbon active:text-paper disabled:opacity-50",
              PAD_COLORS[category]
            )}
          >
            <span aria-hidden className="rounded-full border border-line bg-paper px-2 text-xs text-carbon">
              {i + 1}
            </span>
            {t.sfx[id]}
          </button>
        ))}
      </div>
      <p className="hidden text-sm text-ink-muted sm:block">{t.mc.soundsHint}</p>
      {effects.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {effects.map((sound) => (
            <li key={sound.id} className="flex flex-col gap-1">
              <button
                type="button"
                disabled={output === "stage" && !isLive}
                onClick={() => playCustom(sound.id)}
                className="live min-h-20 flex-1 rounded-card border border-line bg-highlight p-3 text-left text-sm font-bold break-words active:bg-carbon active:text-paper disabled:opacity-50"
              >
                {sound.name}
              </button>
              <Button aria-label={fill(t.sound.delete, { name: sound.name })} onClick={() => setDeleting(sound)}>
                <Trash2 size={16} aria-hidden />
              </Button>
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
                variant={track.id === bgmId ? "primary" : "outline"}
                aria-pressed={track.id === bgmId}
                disabled={!isLive}
                className="min-w-0 flex-1"
                onClick={() => send({ type: "bgm", soundId: track.id === bgmId ? null : track.id, volume: BGM_VOLUME })}
              >
                <Music size={18} aria-hidden />
                <span className="truncate">{track.name}</span>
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
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <Segmented
          label={t.mc.output}
          value={output}
          onChange={setOutput}
          options={[
            { value: "stage", label: t.mc.outputStage },
            { value: "local", label: t.mc.outputLocal }
          ]}
        />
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
