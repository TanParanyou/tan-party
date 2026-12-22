import type { Leader } from "@tan-party/contracts";
import { Check } from "lucide-react";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Tables are often only a number, which says nothing on its own on a big screen. */
export function useTeamRows(rows: Leader[]): Leader[] {
  const { t } = useI18n();
  return rows.map((row) => (/^\d+$/.test(row.name) ? { ...row, name: fill(t.guest.table, { n: row.name }) } : row));
}

/** Horizontal bars with the value written out, so colour and length are never the only signal. */
export function Bars({
  rows,
  correct,
  split = false
}: {
  rows: Leader[];
  correct?: number | null;
  /** Two columns past four rows: the big screen cannot scroll. */
  split?: boolean;
}) {
  const top = Math.max(1, ...rows.map((row) => row.score));
  const isSplit = split && rows.length > 4;
  return (
    <ol
      className={cn("grid w-full gap-x-[1em] gap-y-[0.5em]", isSplit && "grid-flow-col grid-cols-2")}
      style={isSplit ? { gridTemplateRows: `repeat(${Math.ceil(rows.length / 2)}, auto)` } : undefined}
    >
      {rows.map((row, i) => (
        <li
          key={`${i}-${row.name}`}
          className="relative min-w-0 overflow-hidden rounded-[0.5em] border border-current"
        >
          <span
            aria-hidden
            className={cn("absolute inset-y-0 left-0", correct === i ? "bg-mint" : "bg-accent", "opacity-40")}
            style={{ width: `${(row.score / top) * 100}%` }}
          />
          <span className="relative flex items-center justify-between gap-[1em] px-[0.6em] py-[0.25em] font-bold">
            <span className="flex min-w-0 items-center gap-[0.4em]">
              {correct === i ? <Check className="size-[1em] shrink-0" aria-hidden /> : null}
              <span className="truncate leading-[1.5]">{row.name}</span>
            </span>
            <span className="tabular-nums">{row.score}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
