"use client";

import {
  bulkGuestsResultSchema,
  guestSchema,
  type BulkGuestsInput,
  type Guest,
  type UpdateGuestInput
} from "@tan-party/contracts";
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
  const base = `/v1/events/${eventId}`;
  const path = `${base}/guests`;
  const guests = useApi(path, guestListSchema, {
    refetchInterval: (query) => {
      const known = query.state.data?.filter((guest) => guest.checkedInAt).length;
      return checkedIn !== undefined && known !== undefined && known !== checkedIn ? CATCH_UP_MS : false;
    }
  });
  const checkin = useAction(
    (guest: Guest) => api("PUT", `${path}/${guest.id}/checkin`, { checkedIn: !guest.checkedInAt }),
    [path, base]
  );
  const reset = useAction((guest: Guest) => api("DELETE", `${path}/${guest.id}/device`), [path]);
  const update = useAction(
    ({ id, input }: { id: string; input: UpdateGuestInput }) => api("PATCH", `${path}/${id}`, input),
    [path, base]
  );
  const remove = useAction((guest: Guest) => api("DELETE", `${path}/${guest.id}`), [path, base]);
  const bulk = useAction(
    async (input: BulkGuestsInput) => bulkGuestsResultSchema.parse(await api("POST", `${path}/bulk`, input)),
    [path, base]
  );
  return { guests, checkin, reset, update, remove, bulk };
}

export const matchesGuest = (guest: Guest, needle: string): boolean =>
  [guest.name, guest.code, guest.department].some((value) => value?.toLowerCase().includes(needle));
