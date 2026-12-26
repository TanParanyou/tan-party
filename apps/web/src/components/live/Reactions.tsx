"use client";

import { REACTIONS, type Reaction } from "@tan-party/contracts";
import { useCallback, useState } from "react";
import { useI18n } from "@/lib/i18n";

const FLOAT_MS = 2600;
const MAX_ON_SCREEN = 40;

export interface Floating {
  id: number;
  emoji: Reaction;
  left: number;
}

let nextId = 0;

export function useFloating() {
  const [floating, setFloating] = useState<Floating[]>([]);
  const add = useCallback((emoji: Reaction) => {
    const item = { id: nextId++, emoji, left: 5 + Math.random() * 90 };
    setFloating((all) => [...all.slice(1 - MAX_ON_SCREEN), item]);
    setTimeout(() => setFloating((all) => all.filter((one) => one.id !== item.id)), FLOAT_MS);
  }, []);
  return { floating, add };
}

export function ReactionOverlay({ floating }: { floating: Floating[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {floating.map((item) => (
        <span
          key={item.id}
          className="animate-float absolute bottom-0 text-[4.5cqw]"
          style={{ left: `${item.left}%` }}
        >
          {item.emoji}
        </span>
      ))}
    </div>
  );
}

export function ReactionBar({ onReact }: { onReact: (emoji: Reaction) => void }) {
  const { t } = useI18n();
  const labels: Record<Reaction, string> = {
    "👏": t.wall.react_clap,
    "❤️": t.wall.react_heart,
    "😂": t.wall.react_laugh,
    "🎉": t.wall.react_party,
    "🔥": t.wall.react_fire,
    "😍": t.wall.react_love
  };
  const [bursts, setBursts] = useState<{ id: number; emoji: Reaction; index: number }[]>([]);
  const fire = (emoji: Reaction, index: number) => {
    onReact(emoji);
    navigator.vibrate?.(15);
    const id = nextId++;
    setBursts((all) => [...all.slice(-11), { id, emoji, index }]);
    setTimeout(() => setBursts((all) => all.filter((item) => item.id !== id)), 1200);
  };
  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-full h-24 overflow-hidden">
        {bursts.map((item) => (
          <span
            key={item.id}
            className="animate-float absolute bottom-0 -translate-x-1/2 text-3xl"
            style={{ left: `${((item.index + 0.5) / REACTIONS.length) * 100}%` }}
          >
            {item.emoji}
          </span>
        ))}
      </div>
      <div role="group" aria-label={t.wall.reactions} className="grid grid-cols-6 gap-2">
        {REACTIONS.map((emoji, index) => (
          <button
            key={emoji}
            type="button"
            aria-label={labels[emoji]}
            onClick={() => fire(emoji, index)}
            className="min-h-11 rounded-full border border-line-strong bg-paper text-xl transition-transform hover:bg-mist active:scale-90"
          >
            <span aria-hidden>{emoji}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
