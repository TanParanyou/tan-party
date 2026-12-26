"use client";

import type { StageFx } from "@tan-party/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { Confetti } from "./Confetti";

export interface StageFxEvent {
  id: string;
  fx: StageFx;
}

const FX_DURATION_MS: Record<StageFx, number> = {
  confetti: 3500,
  flash: 600,
  pulse: 950
};

/** Tracks short-lived visual FX bursts triggered live by the MC. */
export function useStageFx() {
  const [effects, setEffects] = useState<StageFxEvent[]>([]);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const trigger = useCallback((fx: StageFx) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setEffects((prev) => [...prev, { id, fx }]);
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      setEffects((prev) => prev.filter((item) => item.id !== id));
    }, FX_DURATION_MS[fx]);
    timersRef.current.add(timer);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  return { effects, trigger };
}

export function StageFxOverlay({ effects }: { effects: StageFxEvent[] }) {
  if (effects.length === 0) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-30 overflow-hidden motion-reduce:hidden">
      {effects.map(({ id, fx }) => {
        if (fx === "confetti") return <Confetti key={id} />;
        if (fx === "flash") return <div key={id} className="stage-fx-flash absolute inset-0 bg-paper" />;
        return (
          <div
            key={id}
            className="stage-fx-pulse absolute top-1/2 left-1/2 size-[32cqw] -translate-x-1/2 -translate-y-1/2 rounded-full border-[0.8cqw] border-accent"
          />
        );
      })}
    </div>
  );
}
