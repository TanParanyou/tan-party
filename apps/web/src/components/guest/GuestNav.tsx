"use client";

import { MessageSquareText, Mic, PartyPopper, Shirt } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const TABS = [
  { value: "party", Icon: PartyPopper },
  { value: "song", Icon: Mic },
  { value: "wall", Icon: MessageSquareText },
  { value: "title", Icon: Shirt }
] as const;
export type GuestTab = (typeof TABS)[number]["value"];

export function GuestNav({
  tab,
  onChange,
  alert
}: {
  tab: GuestTab;
  onChange: (tab: GuestTab) => void;
  /** The tab where something is waiting for this guest. */
  alert: GuestTab | null;
}) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t.tabs.label}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex h-16 max-w-md">
        {TABS.map(({ value, Icon }) => {
          const isCurrent = tab === value;
          return (
            <li key={value} className="flex-1">
              <button
                type="button"
                aria-current={isCurrent ? "page" : undefined}
                onClick={() => {
                  onChange(value);
                  window.scrollTo({ top: 0 });
                }}
                className={cn(
                  "flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs font-medium",
                  isCurrent ? "font-semibold text-carbon" : "text-ink-muted"
                )}
              >
                <span className="relative flex items-center justify-center px-3 py-0.5">
                  <Icon size={20} strokeWidth={isCurrent ? 2.4 : 1.8} aria-hidden />
                  {alert === value && !isCurrent ? (
                    <span className="absolute -top-0.5 right-1.5 size-2 rounded-full bg-bad">
                      <span className="sr-only">{t.tabs.waiting}</span>
                    </span>
                  ) : null}
                </span>
                {t.tabs[value]}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
