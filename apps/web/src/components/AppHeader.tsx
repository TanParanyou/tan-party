"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { ColorModeButton } from "./admin/ColorModeButton";
import { Button } from "./ui/Button";

export function AppHeader({ title, children }: { title?: string; children?: ReactNode }) {
  const { t, toggleLocale } = useI18n();
  return (
    <header className="border-b border-line bg-wash">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <h1 className={title ? "min-w-0 text-xl font-bold" : "font-display text-2xl"}>
          {title ?? t.common.appName}
        </h1>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {children}
          <ColorModeButton className="hidden px-0 in-[.admin]:inline-flex" />
          <Button className="in-[.admin]:border-transparent" onClick={toggleLocale}>{t.common.switchLocale}</Button>
        </div>
      </div>
    </header>
  );
}
