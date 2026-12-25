"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import { Input } from "./Field";

/** A table on a wide screen, a list of rows on a phone. The last column holds the row's action. */
export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-card border border-line">
      <table className="w-full text-left max-md:block">
        <thead className="bg-wash text-xs max-md:sr-only">
          <tr>
            {head.map((cell, i) => (
              <th key={i} scope="col" className="px-4 py-2.5 font-medium whitespace-nowrap last:text-right">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-md:block">{children}</tbody>
      </table>
    </div>
  );
}

export function Row({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <tr className={cn("border-t border-line hover:bg-wash max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:px-4 max-md:py-3 max-md:first:border-t-0", className)}>
      {children}
    </tr>
  );
}

export function Cell({
  label,
  wide = false,
  className,
  children
}: {
  /** Shown before the value on a phone, where the header is not visible. */
  label?: string;
  /** Takes the whole line on a phone. */
  wide?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <td className={cn("h-13 px-4 py-2 last:text-right max-md:h-auto max-md:p-0 max-md:last:ml-auto", wide && "max-md:basis-full", className)}>
      {label ? <span className="text-ink-muted md:hidden">{label} </span> : null}
      {children}
    </td>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-line px-5 py-12 text-center text-ink-muted">
      <p className="font-semibold text-carbon">{title}</p>
      {children}
    </div>
  );
}

const PAGE_SIZE = 20;

/** Cuts a filtered list into pages. A filter that shortens the list never leaves an empty page. */
export function usePages<T>(rows: T[]) {
  const [wanted, setPage] = useState(0);
  const last = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1);
  const page = Math.min(wanted, last);
  const from = page * PAGE_SIZE;
  return { rows: rows.slice(from, from + PAGE_SIZE), pager: { page, last, from, total: rows.length, setPage } };
}

export function Pager({ page, last, from, total, setPage }: ReturnType<typeof usePages>["pager"]) {
  const { t } = useI18n();
  if (last === 0) return null;
  return (
    <div className="flex items-center gap-2 text-ink-muted">
      <p role="status" className="mr-auto">
        {fill(t.admin.pageOf, { from: from + 1, to: Math.min(from + PAGE_SIZE, total), total })}
      </p>
      <Button className="px-0" aria-label={t.admin.prevPage} disabled={page === 0} onClick={() => setPage(page - 1)}>
        <ChevronLeft size={18} aria-hidden />
      </Button>
      <Button className="px-0" aria-label={t.admin.nextPage} disabled={page === last} onClick={() => setPage(page + 1)}>
        <ChevronRight size={18} aria-hidden />
      </Button>
    </div>
  );
}

export function SearchInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative w-full sm:w-80">
      <Search size={18} aria-hidden className="absolute top-1/2 left-4 z-1 -translate-y-1/2 text-ink-muted" />
      <Input
        label={label}
        hideLabel
        type="search"
        placeholder={label}
        value={value}
        onChange={(change) => onChange(change.target.value)}
        autoComplete="off"
        className="pl-11"
      />
    </div>
  );
}
