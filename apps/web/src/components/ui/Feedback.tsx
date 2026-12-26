"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

const SLOW_MS = 8_000;

export function ErrorText({ error }: { error?: Error | null | undefined }) {
  const { t } = useI18n();
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 text-sm font-bold">
      <TriangleAlert size={18} className="shrink-0 text-ember" aria-hidden />
      {(error instanceof ApiError && error.message) || t.common.genericError}
    </p>
  );
}

/** Loading skeleton and failure states for a query whose data is needed before anything can render. */
export function QueryGate({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  const { t } = useI18n();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (error) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [error]);

  if (!error) {
    return (
      <div role="status" className="flex flex-col gap-4 py-4">
        <span className="sr-only">{t.common.loading}</span>
        <div className="grid gap-3">
          <div className="h-8 w-1/3 animate-pulse rounded-lg bg-mist" />
          <div className="h-24 w-full animate-pulse rounded-card bg-mist" />
          <div className="h-14 w-full animate-pulse rounded-card bg-mist" />
          <div className="h-14 w-5/6 animate-pulse rounded-card bg-mist" />
        </div>
        {slow ? (
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-card border border-line bg-wash px-4 py-3 text-sm text-ink-muted">
            <span>{t.room.connectingSlow}</span>
            <Button onClick={onRetry}>{t.common.retry}</Button>
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-8 text-center">
      {error instanceof ApiError && error.status < 500 && !error.message ? null : (
        <ErrorText error={error} />
      )}
      <Button onClick={onRetry}>{t.common.retry}</Button>
    </div>
  );
}

export function Panel({
  title,
  action,
  className,
  children
}: {
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 rounded-card border border-line p-4", className)}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
