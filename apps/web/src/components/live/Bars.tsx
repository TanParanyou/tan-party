import type { Leader } from "@tan-party/contracts";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Horizontal bars with the value written out, so colour and length are never the only signal. */
export function Bars({ rows, correct }: { rows: Leader[]; correct?: number | null }) {
  const top = Math.max(1, ...rows.map((row) => row.score));
  return (
    <ol className="flex w-full flex-col gap-[0.5em]">
      {rows.map((row, i) => (
        <li
          key={`${i}-${row.name}`}
          className="relative overflow-hidden rounded-[0.5em] border border-current"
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
