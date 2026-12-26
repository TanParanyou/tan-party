"use client";

import type { ClientMessage, StageFx } from "@tan-party/contracts";
import { CircleDot, MonitorOff, Sparkles, Zap } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface LiveFxBarProps {
  blackout: boolean;
  isLive: boolean;
  send: (message: ClientMessage) => boolean;
}

const FX_ITEMS: { fx: StageFx; key: string; Icon: typeof Sparkles }[] = [
  { fx: "confetti", key: "Q", Icon: Sparkles },
  { fx: "flash", key: "W", Icon: Zap },
  { fx: "pulse", key: "E", Icon: CircleDot }
];

/** Dedicated 1-tap Live FX pad bar kept visible under the 16:9 Stage Preview. */
export function LiveFxBar({ blackout, isLive, send }: LiveFxBarProps) {
  const { t } = useI18n();

  const fireFx = (fx: StageFx) => {
    if (!send({ type: "fx_trigger", fx })) return;
    toast(t.fx[`sent_${fx}`]);
  };
  const toggleBlackout = () => {
    if (!send({ type: "blackout", active: !blackout })) return;
    toast(!blackout ? t.fx.blackoutOn : t.fx.blackoutOff);
  };

  const actionsRef = useRef({ fireFx, toggleBlackout, isLive });
  actionsRef.current = { fireFx, toggleBlackout, isLive };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!actionsRef.current.isLive || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector("dialog[open], :popover-open")) return;
      if (
        event.target instanceof Element &&
        event.target.closest("input:not([type=range]), select, textarea, button, a, [contenteditable]")
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "q") actionsRef.current.fireFx("confetti");
      else if (key === "w") actionsRef.current.fireFx("flash");
      else if (key === "e") actionsRef.current.fireFx("pulse");
      else if (key === "b") actionsRef.current.toggleBlackout();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="rounded-card border border-line bg-wash p-2.5">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <span className="text-xs font-semibold text-ink-muted">{t.fx.title}</span>
        <span className="hidden font-mono text-xs text-ink-muted sm:inline">{t.fx.hotkeysHint}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {FX_ITEMS.map(({ fx, key, Icon }) => (
          <button
            key={fx}
            type="button"
            disabled={!isLive}
            aria-keyshortcuts={key}
            onClick={() => fireFx(fx)}
            className="flex min-h-12 items-center justify-between gap-2 rounded-card border border-line-strong bg-paper px-3 text-xs font-semibold text-carbon transition-colors hover:bg-mist active:bg-carbon active:text-paper disabled:opacity-50"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Icon size={16} aria-hidden className="shrink-0" />
              <span className="truncate">{t.fx[fx]}</span>
            </span>
            <kbd className="hidden rounded border border-line bg-wash px-1.5 py-0.5 font-mono text-xs text-ink-muted sm:inline">
              {key}
            </kbd>
          </button>
        ))}
        <button
          type="button"
          disabled={!isLive}
          aria-pressed={blackout}
          aria-keyshortcuts="B"
          onClick={toggleBlackout}
          className={cn(
            "flex min-h-12 items-center justify-between gap-2 rounded-card border px-3 text-xs font-semibold transition-colors disabled:opacity-50",
            blackout
              ? "border-ember bg-ember text-on-ember"
              : "border-line-strong bg-paper text-carbon hover:bg-mist"
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <MonitorOff size={16} aria-hidden className="shrink-0" />
            <span className="truncate">{blackout ? t.fx.blackoutClear : t.fx.blackout}</span>
          </span>
          <kbd
            className={cn(
              "hidden rounded border px-1.5 py-0.5 font-mono text-xs sm:inline",
              blackout ? "border-on-ember/40 text-on-ember" : "border-line bg-wash text-ink-muted"
            )}
          >
            B
          </kbd>
        </button>
      </div>
    </div>
  );
}
