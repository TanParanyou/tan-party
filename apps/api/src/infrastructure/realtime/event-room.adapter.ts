import type { EventRoomPort } from "../../application/ports/event-room.port.js";
import type { EventRoomDO } from "./event-room.do.js";

export const ROOM_ROLE_HEADER = "x-room-role";
export const ROOM_PLAYER_HEADER = "x-room-player";

export function createEventRoomAdapter(namespace: DurableObjectNamespace<EventRoomDO>): EventRoomPort {
  const room = (eventId: string) => namespace.get(namespace.idFromName(eventId));
  return {
    publishDraw: async (eventId, draw) => room(eventId).publishDraw(draw),
    publishVote: async (eventId, vote) => room(eventId).publishVote(vote),
    patchState: async (eventId, patch) => room(eventId).patchState(patch),
    notify: async (eventId, topic) => room(eventId).notify(topic),
    log: async (eventId, entry) => room(eventId).log(entry),
    tellGuests: async (eventId, update) => room(eventId).tellGuests(update),
    award: async (eventId, award) => room(eventId).award([award]),
    scores: async (eventId) => room(eventId).scoreList(),
    setBots: async (eventId, bots) => room(eventId).setBots(bots),
    destroy: async (eventId) => room(eventId).destroy(),
    game: async (eventId, command, question) => room(eventId).game(command, question),
    publishCounts: async (eventId, counts) => room(eventId).publishCounts(counts),
    disconnectControl: async (eventId) => room(eventId).disconnectControl(),
    allowAttempt: async (eventId, key, limit) => room(eventId).allowAttempt(key, limit),
    refundAttempt: async (eventId, key) => room(eventId).refundAttempt(key),
    connect: async (eventId, request, role, player) => {
      const headers = new Headers(request.headers);
      headers.set(ROOM_ROLE_HEADER, role);
      headers.delete(ROOM_PLAYER_HEADER);
      if (player) headers.set(ROOM_PLAYER_HEADER, encodeURIComponent(JSON.stringify(player)));
      return room(eventId).fetch(new Request(request, { headers }));
    }
  };
}
