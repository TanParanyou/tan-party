"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const GAP = 6;
const MARGIN = 12;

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
  const [open, setOpen] = useState(false);

  const place = () => {
    const box = button.current?.getBoundingClientRect();
    const menu = list.current;
    if (!box || !menu) return;
    const width = Math.min(288, window.innerWidth - MARGIN * 2);
    const below = window.innerHeight - box.bottom - GAP - MARGIN;
    const estimatedHeight = Math.min(320, menu.scrollHeight || 200);
    const openUp = below < estimatedHeight && box.top - GAP - MARGIN > below;
    menu.style.top = openUp ? `${Math.max(MARGIN, box.top - GAP - estimatedHeight)}px` : `${box.bottom + GAP}px`;
    if (align === "end") {
      const right = Math.max(MARGIN, document.documentElement.clientWidth - box.right);
      menu.style.right = `${Math.min(right, window.innerWidth - width - MARGIN)}px`;
      menu.style.left = "auto";
    } else {
      const left = Math.max(MARGIN, Math.min(box.left, window.innerWidth - width - MARGIN));
      menu.style.left = `${left}px`;
      menu.style.right = "auto";
    }
  };

  useEffect(() => {
    if (!open) return;
    const onScroll = () => list.current?.hidePopover?.();
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const items = [...(list.current?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)") ?? [])];
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : event.key === "ArrowDown"
            ? (current + 1 + items.length) % items.length
            : (current - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={className}
      >
        {trigger}
      </button>
      <div
        ref={list}
        id={id}
        role="menu"
        popover="auto"
        onBeforeToggle={place}
        onToggle={(event) => setOpen(event.newState === "open")}
        onKeyDown={onKeyDown}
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
