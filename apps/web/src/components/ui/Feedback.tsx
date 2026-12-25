"use client";

import { LoaderCircle, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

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

/** Loading and failure states for a query whose data is needed before anything can render. */
export function QueryGate({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  const { t } = useI18n();
  if (!error) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 p-8">
        <LoaderCircle className="animate-spin" size={20} aria-hidden />
        {t.common.loading}
      </p>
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
        <h2 className="text-base font-semibold in-[.live]:text-lg in-[.live]:font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
