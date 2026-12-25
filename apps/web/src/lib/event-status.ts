import type { PublicEvent } from "@tan-party/contracts";

export type EventStatus = "rehearsal" | "upcoming" | "today" | "past" | "noDate";

/** The day on this device's calendar, which is the venue's for anyone running the event. */
export const localDay = (now: Date): string =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");

export function eventStatus(event: Pick<PublicEvent, "isRehearsal" | "eventDate">, now = new Date()): EventStatus {
  if (event.isRehearsal) return "rehearsal";
  if (!event.eventDate) return "noDate";
  const today = localDay(now);
  return event.eventDate === today ? "today" : event.eventDate > today ? "upcoming" : "past";
}

/** Noon, so no time zone can move the date to the day before. */
export const formatDay = (day: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${day}T12:00:00`));
