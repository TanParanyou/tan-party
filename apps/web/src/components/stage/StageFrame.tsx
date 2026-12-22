"use client";

import type { PublicEvent } from "@tan-party/contracts";
import type { ReactNode } from "react";
import { QrCode } from "@/components/QrCode";
import { useI18n } from "@/lib/i18n";

interface StageFrameProps {
  event: PublicEvent;
  joinUrl: string;
  /** Short scene name on the ribbon. English in both languages: Antonio has no Thai. */
  title: string;
  /** What this scene is about right now, such as the prize. */
  subject?: string | undefined;
  children: ReactNode;
}

/** Ribbon title and join QR, the same on every scene: late guests can always scan in. */
export function StageFrame({ event, joinUrl, title, subject, children }: StageFrameProps) {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col gap-[1.2cqw] px-[3cqw] pt-[1.6cqw] pb-[1.6cqw]">
      <header className="flex shrink-0 items-center gap-[2.4cqw]">
        <div className="relative shrink-0 px-[3.6cqw] pt-[1cqw] pb-[2.1cqw] text-carbon">
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
            <path
              d="M0 10C22 -2 40 16 62 7S88 3 100 8L96 50L100 92C78 101 62 84 38 92S12 98 0 92L4 50Z"
              fill="var(--ribbon)"
            />
          </svg>
          <h2 className="relative font-display text-[5.6cqw] leading-[0.95] font-bold tracking-[-0.02em] whitespace-nowrap uppercase">{title}</h2>
        </div>
        <p className="line-clamp-2 min-w-0 flex-1 text-[3.2cqw] leading-[1.35] font-bold">{subject}</p>
        <div className="flex shrink-0 items-center gap-[0.8cqw] rounded-[1cqw] bg-paper p-[0.4cqw] pr-[1.2cqw] text-carbon">
          <QrCode value={joinUrl} label={t.stage.qrAlt} className="w-[8.4cqw]" />
          <div>
            <p className="text-[1.4cqw] font-bold">{t.stage.join}</p>
            <p className="font-display text-[2.4cqw] leading-tight">{event.code}</p>
          </div>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-[1.5cqw]">{children}</div>
    </div>
  );
}
