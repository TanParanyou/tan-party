import type { ReactNode } from "react";

/** Shared minimal shell wrapper for team routes (all surfaces now use the root design system). */
export function AdminSurface({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh">{children}</div>;
}
