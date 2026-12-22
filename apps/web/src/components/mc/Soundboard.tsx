"use client";

import type { ClientMessage, SfxId } from "@tan-party/contracts";
import { Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { useI18n } from "@/lib/i18n";
import { playSfx, SFX, stopAllSfx, type SfxCategory } from "@/lib/sfx";
import { cn } from "@/lib/utils";

const PAD_COLORS: Record<SfxCategory, string> = {
  hype: "bg-sunburst",
  win: "bg-mint",
  comedy: "bg-lavender",
  alert: "bg-ember"
};
type Output = "stage" | "local";

export function Soundboard({ isLive, send }: { isLive: boolean; send: (message: ClientMessage) => void }) {
  const { t } = useI18n();
  const [output, setOutput] = useState<Output>("stage");
  const [volume, setVolume] = useState(0.8);

  const play = (sfxId: SfxId) => {
    if (output === "local") playSfx(sfxId, volume);
    else send({ type: "soundboard_trigger", sfxId, volume });
  };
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
              "flex min-h-20 flex-col items-start justify-between gap-1 rounded-[18px] border border-carbon p-3 text-left text-sm font-bold active:bg-carbon active:text-paper disabled:opacity-50",
              PAD_COLORS[category]
            )}
          >
            <span aria-hidden className="rounded-full border border-carbon bg-paper px-2 text-xs text-carbon">
              {i + 1}
            </span>
            {t.sfx[id]}
          </button>
        ))}
      </div>
      <p className="hidden text-sm text-ink-muted sm:block">{t.mc.soundsHint}</p>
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
            className="h-6 w-full accent-carbon"
          />
        </label>
      </div>
    </Panel>
  );
}
