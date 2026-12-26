"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { ColorModeButton } from "./admin/ColorModeButton";
import { Button } from "./ui/Button";

export function AppHeader({ title, children }: { title?: string; children?: ReactNode }) {
  const { t, toggleLocale } = useI18n();
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-paper">
      <div className="mx-auto flex min-h-15 max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
        {title ? (
          <p className="min-w-0 truncate text-base font-semibold">{title}</p>
        ) : (
          <Link href="/" className="font-display text-2xl leading-none hover:opacity-80">
            {t.common.appName}
          </Link>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {children}
          <ColorModeButton className="px-0" />
          <Button variant="quiet" onClick={toggleLocale}>
            {t.common.switchLocale}
          </Button>
        </div>
      </div>
    </header>
  );
}
