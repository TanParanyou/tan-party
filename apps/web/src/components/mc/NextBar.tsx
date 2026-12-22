"use client";

import { SkipForward } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/Feedback";
import { fill, useI18n } from "@/lib/i18n";
import { useCues } from "./useCues";

/** The whole evening on one button. Stays in reach whichever panel is open. */
export function NextBar({ eventId, cueId, disabled }: { eventId: string; cueId: string | null; disabled: boolean }) {
  const { t } = useI18n();
  const { cues, run } = useCues(eventId);
  const list = cues.data ?? [];
  if (list.length === 0) return null;
  const at = list.findIndex((cue) => cue.id === cueId);
  const next = list[at + 1];
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-carbon bg-paper pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">
            {at >= 0 ? fill(t.show.now, { n: at + 1, total: list.length, title: list[at]?.title ?? "" }) : t.show.notStarted}
          </p>
          <p className="truncate font-bold">{next ? next.title : t.show.finished}</p>
          <ErrorText error={run.error} />
        </div>
        <Button
          variant="accent"
          className="min-h-14 shrink-0 px-6 text-base"
          disabled={disabled || !next}
          isLoading={run.isPending}
          onClick={() => next && run.mutate(next)}
        >
          {run.isPending ? null : <SkipForward size={20} aria-hidden />}
          {at >= 0 ? t.show.next : t.show.begin}
        </Button>
      </div>
    </div>
  );
}
