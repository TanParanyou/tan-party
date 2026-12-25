"use client";

import { X } from "lucide-react";
import { useRef, useState } from "react";
import type { PendingItem, PendingKind, usePending } from "@/components/admin/usePending";
import { Button } from "@/components/ui/Button";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { Tag } from "@/components/ui/Tag";
import { fill, useI18n } from "@/lib/i18n";

const FILTERS = ["all", "wall", "song", "entry"] as const;
type Filter = "all" | PendingKind;

export function ApprovalQueue({ pending }: { pending: ReturnType<typeof usePending> }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<Filter>("all");
  const list = useRef<HTMLUListElement>(null);
  const { items, decide } = pending;
  const of = (kind: Filter) => items.filter((item) => kind === "all" || item.kind === kind);
  const shown = of(filter);
  const answer = (item: PendingItem, ok: boolean) =>
    decide.mutate(
      { item, ok },
      // The pressed button is gone with its row, so the keyboard moves on to the list
      { onSuccess: () => list.current?.focus({ preventScroll: true }) }
    );
  return (
    <Panel title={t.admin.pending}>
      <div className="overflow-x-auto">
        <Segmented
          label={t.admin.pending}
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((value) => ({ value, label: fill(t.admin[`tab_${value}`], { n: of(value).length }) }))}
        />
      </div>
      <ErrorText error={decide.error} />
      {!pending.isReady ? (
        <QueryGate error={pending.error} onRetry={pending.refetch} />
      ) : shown.length === 0 ? (
        <p className="py-3 text-ink-muted">{t.admin.queueDone}</p>
      ) : (
        <ul ref={list} tabIndex={-1} aria-label={t.admin.pending} className="max-h-[32rem] divide-y divide-line overflow-y-auto outline-none">
          {shown.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              {item.photo ? (
                <a href={item.photo} target="_blank" className="shrink-0">
                  <img src={item.photo} alt={fill(t.wall.photoBy, { name: item.title })} loading="lazy" className="size-12 rounded-lg bg-mist object-cover" />
                </a>
              ) : null}
              <div className="min-w-0 flex-1 basis-40">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="break-words">{item.title}</span>
                  <Tag>{t.admin[`kind_${item.kind}`]}</Tag>
                </p>
                <p className="break-words text-ink-muted">{item.detail}</p>
              </div>
              <div className="ml-auto flex gap-2">
                <Button className="px-0" aria-label={fill(t.admin.rejectOne, { name: item.title })} disabled={decide.isPending} onClick={() => answer(item, false)}>
                  <X size={18} aria-hidden />
                </Button>
                <Button aria-label={fill(t.admin.approveOne, { name: item.title })} disabled={decide.isPending} onClick={() => answer(item, true)}>
                  {t.contest.approve}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
