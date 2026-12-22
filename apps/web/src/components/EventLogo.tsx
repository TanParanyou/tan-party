"use client";

import type { PublicEvent } from "@tan-party/contracts";
import { useI18n } from "@/lib/i18n";
import { logoUrl } from "@/lib/live";

export function EventLogo({
  event,
  className
}: {
  event: Pick<PublicEvent, "code" | "logoId" | "name">;
  className?: string;
}) {
  const { loc } = useI18n();
  if (!event.logoId) return null;
  return <img src={logoUrl(event.code, event.logoId)} alt={loc(event.name)} className={className} />;
}
