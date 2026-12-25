"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { ColorModeButton } from "./admin/ColorModeButton";
import { Button } from "./ui/Button";

export function AppHeader({ title, children }: { title?: string; children?: ReactNode }) {
  const { t, toggleLocale } = useI18n();
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-wash in-[.admin]:bg-paper">
      <div className="mx-auto flex min-h-15 max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
        <p className={title ? "min-w-0 truncate text-base font-semibold" : "font-display text-2xl leading-none"}>
          {title ?? t.common.appName}
        </p>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {children}
          <ColorModeButton className="hidden px-0 in-[.admin]:inline-flex" />
          <Button className="in-[.admin]:border-transparent" onClick={toggleLocale}>
            {t.common.switchLocale}
          </Button>
        </div>
      </div>
    </header>
  );
}
