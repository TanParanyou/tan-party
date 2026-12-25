import type { ReactNode } from "react";

export function PageHead({ title, hint, children }: { title: string; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="mr-auto min-w-0">
        <h1 className="text-2xl font-semibold break-words">{title}</h1>
        {hint ? <p className="text-ink-muted">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}
