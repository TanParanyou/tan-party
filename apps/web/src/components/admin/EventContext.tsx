"use client";

import type { EventDetail } from "@tan-party/contracts";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useRoom } from "@/lib/use-room";

interface EventAdmin {
  event: EventDetail;
  /** API path of the event, also its cache key. */
  path: string;
  room: ReturnType<typeof useRoom>;
}

const EventContext = createContext<EventAdmin | null>(null);

/** One live connection for every page of the event, so moving between them never reconnects. */
export function EventProvider({ event, children }: { event: EventDetail; children: ReactNode }) {
  const room = useRoom(event.id, "console");
  const value = useMemo(() => ({ event, path: `/v1/events/${event.id}`, room }), [event, room]);
  return <EventContext.Provider value={value}>{children}</EventContext.Provider>;
}

export function useEvent(): EventAdmin {
  const value = useContext(EventContext);
  if (!value) throw new Error("useEvent must be used inside EventProvider");
  return value;
}

/** The big screen only counts as lost if it was open before; until then it is just not open yet. */
export function useStageStatus(): "on" | "lost" | "off" {
  const { room } = useEvent();
  if ((room.stats?.stages ?? 0) > 0) return "on";
  return room.log.some(({ kind }) => kind === "stage_on" || kind === "stage_off") ? "lost" : "off";
}
