"use client";

import { useEvent } from "@/components/admin/EventContext";
import { Entries } from "@/components/contest/Entries";

export default function EventContestPage() {
  const { event } = useEvent();
  return <Entries eventId={event.id} canReview />;
}
