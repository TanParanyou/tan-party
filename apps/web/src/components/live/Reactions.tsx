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
  return (
    <div role="group" aria-label={t.wall.reactions} className="grid grid-cols-6 gap-2">
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onReact(emoji)}
          className="min-h-12 rounded-full border border-carbon text-2xl transition-transform active:scale-90"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
