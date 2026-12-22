"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";

const SHOW_MS = 3_000;

let current: { id: number; text: string } | null = null;
let timer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();

function show(next: typeof current): void {
  current = next;
  for (const listener of listeners) listener();
}

/** Confirms something that already happened. Errors stay next to what failed instead. */
export function toast(text: string): void {
  clearTimeout(timer);
  show({ id: (current?.id ?? 0) + 1, text });
  timer = setTimeout(() => show(null), SHOW_MS);
}

export function Toaster() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null
  );
  const ref = useRef<HTMLDivElement>(null);
  // An open dialog covers every z-index; only a popover opened after it is drawn above it
  useEffect(() => {
    const element = ref.current;
    if (!shown || !element) return;
    element.showPopover?.();
    return () => element.hidePopover?.();
  }, [shown]);
  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      className="pointer-events-none fixed inset-x-0 top-4 bottom-auto z-50 flex w-full justify-center overflow-visible bg-transparent px-4"
    >
      {shown ? (
        <p
          key={shown.id}
          className="flex animate-pop items-center gap-2 rounded-full border border-paper bg-carbon px-5 py-3 text-sm font-bold text-paper"
        >
          <Check size={18} aria-hidden />
          {shown.text}
        </p>
      ) : null}
    </div>
  );
}
