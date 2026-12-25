"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useEvent } from "@/components/admin/EventContext";
import { useGuests } from "@/components/admin/useGuests";
import { buttonClass } from "@/components/ui/Button";
import { Panel, QueryGate } from "@/components/ui/Feedback";
import { arrivalsByDepartment, arrivalsByTime } from "@/lib/arrivals";
import { fill, useI18n } from "@/lib/i18n";

const percent = (part: number, whole: number) => `${whole > 0 ? (part / whole) * 100 : 0}%`;

export function CheckinPanel({ checkedIn, total }: { checkedIn: number; total: number }) {
  const { t } = useI18n();
  const { event } = useEvent();
  const { guests } = useGuests(event.id, checkedIn);
  const departments = useMemo(() => arrivalsByDepartment(guests.data ?? []), [guests.data]);
  const times = useMemo(() => arrivalsByTime(guests.data ?? []), [guests.data]);
  const most = Math.max(1, ...times.map(({ count }) => count));
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
  return (
    <Panel
      title={t.admin.checkinTitle}
      action={
        <Link href={`/dashboard/${event.id}/guests`} className={buttonClass("quiet")}>
          {t.admin.seeGuests}
        </Link>
      }
    >
      <p>{fill(t.admin.arrivedOf, { n: checkedIn, total })}</p>
      <Meter value={percent(checkedIn, total)} />
      {!guests.data ? (
        <QueryGate error={guests.error} onRetry={() => void guests.refetch()} />
      ) : (
        <div className="grid gap-7 sm:grid-cols-2">
          <section className="flex min-w-0 flex-col gap-2.5">
            <h3 className="text-sm font-semibold">{t.admin.byDepartment}</h3>
            <ul className="flex max-h-44 flex-col gap-2 overflow-y-auto">
              {departments.map(({ department, arrived, total: size }) => (
                <li key={department ?? ""} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-2.5 text-[0.8125rem]">
                  <span className="truncate">{department ?? t.admin.noDepartment}</span>
                  <Meter value={percent(arrived, size)} />
                  <span className="font-mono">
                    {arrived}/{size}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="flex min-w-0 flex-col gap-2.5">
            <h3 className="text-sm font-semibold">{t.admin.byTime}</h3>
            {times.length === 0 ? (
              <p className="text-ink-muted">{t.admin.noArrivals}</p>
            ) : (
              <ol className="flex h-32 gap-1.5 font-mono text-[0.6875rem] text-ink-muted">
                {times.map(({ at, count }) => (
                  <li key={at} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-carbon">{count}</span>
                    <span
                      aria-hidden
                      className="min-h-0.5 w-full rounded-t-sm bg-carbon"
                      style={{ height: `${(count / most) * 70}%` }}
                    />
                    <time dateTime={new Date(at).toISOString()}>{clock.format(at)}</time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </Panel>
  );
}

/** Decorative: the numbers are always written next to it. */
function Meter({ value }: { value: string }) {
  return (
    <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-mist">
      <span className="block h-full rounded-full bg-carbon" style={{ width: value }} />
    </span>
  );
}
