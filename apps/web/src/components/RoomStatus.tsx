"use client";

import { useI18n } from "@/lib/i18n";
import type { RoomStatus as Status } from "@/lib/use-room";
import { cn } from "@/lib/utils";

export function RoomStatus({ status }: { status: Status }) {
  const { t } = useI18n();
  if (status === "denied") return null;
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm font-bold">
      <span
        aria-hidden
        className={cn(
          "size-2.5 rounded-full border border-carbon",
          status === "live" ? "bg-mint" : "animate-tally bg-ember"
        )}
      />
      {t.room[status]}
    </span>
  );
}
