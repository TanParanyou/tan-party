"use client";

import { useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const GAP = 6;

/** A button that opens a list of actions. The browser's popover closes it on Esc or an outside click. */
export function Menu({
  label,
  trigger,
  className,
  align = "start",
  children
}: {
  /** Needed when the trigger shows only an icon. */
  label?: string;
  trigger: ReactNode;
  className: string;
  align?: "start" | "end";
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const place = () => {
    const box = button.current?.getBoundingClientRect();
    if (!box || !list.current) return;
    list.current.style.top = `${box.bottom + GAP}px`;
    if (align === "end") list.current.style.right = `${document.documentElement.clientWidth - box.right}px`;
    else list.current.style.left = `${box.left}px`;
  };
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} aria-label={label} className={className}>
        {trigger}
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        onBeforeToggle={place}
        // Every item acts at once, so the list has no reason to stay open
        onClick={() => list.current?.hidePopover()}
        className="fixed inset-auto m-0 max-h-80 min-w-54 overflow-y-auto rounded-card border border-line-strong bg-paper p-1.5 text-carbon"
      >
        {children}
      </div>
    </>
  );
}

export const menuItemClass = (className?: string) =>
  cn(
    "flex min-h-(--ctl) w-full items-center gap-2.5 rounded-full px-3.5 text-left font-medium hover:bg-mist disabled:opacity-50",
    className
  );
