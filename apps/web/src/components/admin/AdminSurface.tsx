import type { ReactNode } from "react";

/** Puts a page in the admin look (DESIGN.md section 0). Used as the layout of every team route. */
export function AdminSurface({ children }: { children: ReactNode }) {
  return <div className="admin min-h-dvh">{children}</div>;
}
