import type { SupportedLocale } from "@tan-party/contracts";
import type { EventRecord, GuestRecord } from "../application/ports/repositories.js";
import type { EventRoomDO } from "../infrastructure/realtime/event-room.do.js";
import type { AppContainer } from "./container.js";

export interface ApiBindings {
  DB: D1Database;
  EVENT_ROOMS: DurableObjectNamespace<EventRoomDO>;
  PHOTOS: R2Bucket;
  /** Signs sessions, staff/guest tokens and PIN hashes. Required. */
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL: string;
  TRUSTED_ORIGINS?: string;
  /** Shared with the web proxy, so only it can tell us the visitor's real address. */
  PROXY_SECRET?: string;
  /** Optional. Without it guests paste links instead of searching. */
  YOUTUBE_API_KEY?: string;
}

export type Actor =
  | {
      role: "OWNER" | "CO_ORGANIZER" | "MC" | "MODERATOR" | "CHECKIN";
      label: string;
      auth: "account" | "pin";
    }
  | { role: "GUEST"; label: string; auth: "guest"; guest: GuestRecord };

export interface ApiVariables {
  traceId: string;
  locale: SupportedLocale;
  container: AppContainer;
  userId: string;
  event: EventRecord;
  actor: Actor;
}

export interface HonoAppEnv {
  Bindings: ApiBindings;
  Variables: ApiVariables;
}
