"use client";

import { eventDetailSchema } from "@tan-party/contracts";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/AppHeader";
import { EventProvider } from "@/components/admin/EventContext";
import { EventShell } from "@/components/admin/EventShell";
import { QueryGate } from "@/components/ui/Feedback";
import { useApi } from "@/lib/api";
import { useLoginRedirect } from "@/lib/use-login-redirect";

export default function EventLayout({ children }: { children: ReactNode }) {
  const { eventId } = useParams<{ eventId: string }>();
  const event = useApi(`/v1/events/${eventId}`, eventDetailSchema);
  useLoginRedirect(event.error);
  if (!event.data) {
    return (
      <>
        <AppHeader />
        <QueryGate error={event.error} onRetry={() => void event.refetch()} />
      </>
    );
  }
  return (
    // A new key per event: nothing typed or loaded for one may show up in another
    <EventProvider key={eventId} event={event.data}>
      <EventShell>{children}</EventShell>
    </EventProvider>
  );
}
