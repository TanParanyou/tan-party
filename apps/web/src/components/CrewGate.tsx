"use client";

import { eventAccessSchema, type EventRole, type PublicEvent } from "@tan-party/contracts";
import Link from "next/link";
import type { ReactNode } from "react";
import { ApiError, useApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { AppHeader } from "./AppHeader";
import { buttonClass } from "./ui/Button";
import { QueryGate } from "./ui/Feedback";

interface CrewGateProps {
  eventId: string;
  roles: EventRole[];
  children: (event: PublicEvent, role: EventRole) => ReactNode;
}

/** Shows team pages only to the right roles. The API enforces the same rule on every request. */
export function CrewGate({ eventId, roles, children }: CrewGateProps) {
  const { t } = useI18n();
  const access = useApi(`/v1/events/${eventId}/access`, eventAccessSchema);

  if (access.data && roles.includes(access.data.role)) return children(access.data.event, access.data.role);
  const denied = access.data || (access.error instanceof ApiError && access.error.status === 403);
  return (
    <>
      <AppHeader />
      {denied ? (
        <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-12 text-center">
          <p>{t.common.denied}</p>
          <Link href="/" className={buttonClass("primary")}>
            {t.home.staff}
          </Link>
          <Link href="/login" className={buttonClass()}>
            {t.home.organizer}
          </Link>
        </main>
      ) : (
        <QueryGate error={access.error} onRetry={() => void access.refetch()} />
      )}
    </>
  );
}
