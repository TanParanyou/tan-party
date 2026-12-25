import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One row of numbers with dividers. On a narrow screen: two per row, or three over two when there are five. */
export function Stats({ items }: { items: { label: string; value: ReactNode; unit?: string }[] }) {
  const isFive = items.length === 5;
  return (
    <div className="overflow-hidden rounded-card border border-line">
      {/* Each cell draws its own top and left line; the negative margin hides the outer ones */}
      <dl className={cn("-mt-px -ml-px grid lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none", isFive ? "grid-cols-6" : "grid-cols-2")}>
        {items.map(({ label, value, unit }, i) => (
          <div key={label} className={cn("min-w-0 border-t border-l border-line px-3 py-3 sm:px-4", isFive && (i < 3 ? "col-span-2 lg:col-span-1" : "col-span-3 lg:col-span-1"))}>
            <dt className="text-ink-muted">{label}</dt>
            <dd className="text-xl font-semibold">
              <span className="font-mono">{value}</span>
              {unit ? <span className="ml-1.5 text-sm font-normal text-ink-muted">{unit}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
