"use client";

import { Check, SkipForward } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Dot } from "@/components/admin/EventShell";
import { useEvent } from "@/components/admin/EventContext";
import { useCues } from "@/components/mc/useCues";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Tag } from "@/components/ui/Tag";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Where the evening is, and one button for what comes next. */
export function ShowSteps({ cueId }: { cueId: string | null }) {
  const { t } = useI18n();
  const { event, room } = useEvent();
  const { cues, run } = useCues(event.id);
  const list = cues.data ?? [];
  const at = list.findIndex((cue) => cue.id === cueId);
  const next = list[at + 1];
  const scroller = useRef<HTMLOListElement>(null);
  // Scrolls the list only, never the page under the reader
  useEffect(() => {
    const box = scroller.current;
    const current = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && current) box.scrollTop = current.offsetTop - box.offsetTop - current.offsetHeight;
  }, [at]);
  return (
    <Panel
      title={t.mc.show}
      action={
        <Link href={`/mc/${event.id}`} className={buttonClass("quiet")}>
          {t.admin.editShow}
        </Link>
      }
    >
      {!cues.data ? (
        <QueryGate error={cues.error} onRetry={() => void cues.refetch()} />
      ) : list.length === 0 ? (
        <p className="text-ink-muted">{t.admin.noSteps}</p>
      ) : (
        <>
          <ol ref={scroller} className="max-h-80 divide-y divide-line overflow-y-auto">
            {list.map((cue, i) => (
              <li key={cue.id} aria-current={i === at ? "step" : undefined} className="flex items-center gap-3 py-2">
                <span
                  className={cn(
                    "flex size-6.5 shrink-0 items-center justify-center rounded-full border border-line-strong font-mono text-xs",
                    i === at && "border-carbon bg-carbon text-paper",
                    i < at && "text-ink-muted"
                  )}
                >
                  {i < at ? <Check size={14} aria-hidden /> : i + 1}
                </span>
                <span className={cn("min-w-0 flex-1 break-words", i === at && "font-semibold", i < at && "text-ink-muted")}>
                  {cue.title}
                </span>
                {i === at ? (
                  <Tag>
                    <Dot tone="on" />
                    {t.admin.showing}
                  </Tag>
                ) : null}
              </li>
            ))}
          </ol>
          {next ? (
            <Button
              variant="primary"
              className="min-h-11 w-full py-2"
              disabled={room.status !== "live" || room.isDrawing}
              isLoading={run.isPending}
              onClick={() => run.mutate(next)}
            >
              {run.isPending ? null : <SkipForward size={18} aria-hidden />}
              <span className="min-w-0 break-words">
                {fill(at >= 0 ? t.admin.nextStep : t.admin.firstStep, { title: next.title })}
              </span>
            </Button>
          ) : (
            <p className="text-ink-muted">{t.show.finished}</p>
          )}
        </>
      )}
      <ErrorText error={run.error} />
    </Panel>
  );
}
