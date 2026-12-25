"use client";

import { guestSchema, type Guest } from "@tan-party/contracts";
import { z } from "zod";
import { api, useAction, useApi } from "@/lib/api";

const guestListSchema = z.array(guestSchema);
const CATCH_UP_MS = 5_000;

/** The guest list and what the desk may do with one guest. */
export function useGuests(
  eventId: string,
  /** Live count from the room. The list is read again only while it is behind this number. */
  checkedIn?: number
) {
  const path = `/v1/events/${eventId}/guests`;
  const guests = useApi(path, guestListSchema, {
    refetchInterval: (query) => {
      const known = query.state.data?.filter((guest) => guest.checkedInAt).length;
      return checkedIn !== undefined && known !== undefined && known !== checkedIn ? CATCH_UP_MS : false;
    }
  });
  const checkin = useAction(
    (guest: Guest) => api("PUT", `${path}/${guest.id}/checkin`, { checkedIn: !guest.checkedInAt }),
    [path]
  );
  const reset = useAction((guest: Guest) => api("DELETE", `${path}/${guest.id}/device`), [path]);
  return { guests, checkin, reset };
}

export const matchesGuest = (guest: Guest, needle: string): boolean =>
  [guest.name, guest.code, guest.department].some((value) => value?.toLowerCase().includes(needle));
