import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { canAny, staffRoleSchema, type Permission } from "@tan-party/contracts";
import { z } from "zod";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError
} from "../../domain/errors/domain-error.js";
import { signToken, verifyToken } from "../../application/utils/crypto.js";
import type { EventRecord } from "../../application/ports/repositories.js";
import type { Actor, HonoAppEnv } from "../env.js";

const STAFF_TTL_SECONDS = 24 * 60 * 60;
const GUEST_TTL_SECONDS = 7 * 24 * 60 * 60;

const staffTokenSchema = z.object({
  kind: z.literal("staff"),
  eventId: z.string(),
  staffId: z.string(),
  role: staffRoleSchema
});
const guestTokenSchema = z.object({
  kind: z.literal("guest"),
  eventId: z.string(),
  guestId: z.string(),
  deviceId: z.string()
});
type AccessToken = z.infer<typeof staffTokenSchema> | z.infer<typeof guestTokenSchema>;

const cookieName = (kind: AccessToken["kind"], eventId: string) => `tp_${kind}_${eventId}`;

export async function grantAccess(c: Context<HonoAppEnv>, token: AccessToken): Promise<void> {
  const maxAge = token.kind === "staff" ? STAFF_TTL_SECONDS : GUEST_TTL_SECONDS;
  setCookie(
    c,
    cookieName(token.kind, token.eventId),
    await signToken(c.get("container").secret, token, maxAge),
    {
      httpOnly: true,
      sameSite: "Lax",
      secure: c.env.BETTER_AUTH_URL.startsWith("https:"),
      path: "/",
      maxAge
    }
  );
}

export function revokeAccess(c: Context<HonoAppEnv>, kind: AccessToken["kind"], eventId: string): void {
  deleteCookie(c, cookieName(kind, eventId), { path: "/" });
}

async function getSessionUser(c: Context<HonoAppEnv>) {
  const session = await c.get("container").auth.api.getSession({ headers: c.req.raw.headers });
  return session?.user ?? null;
}

export const requireOrganizer: MiddlewareHandler<HonoAppEnv> = async (c, next) => {
  const user = await getSessionUser(c);
  if (!user) throw new UnauthorizedError();
  c.set("userId", user.id);
  await next();
};

/**
 * Loads the event and resolves the caller's role in priority order:
 * account (OWNER / invited member) -> staff PIN -> guest device token.
 * The first resolved actor possessing any required permission wins.
 */
export function requirePermission(...permissions: Permission[]): MiddlewareHandler<HonoAppEnv> {
  return async (c, next) => {
    const event = await c.get("container").events.findById(c.req.param("eventId") ?? "");
    if (!event) throw new NotFoundError("ไม่พบงานนี้", "Event not found");

    const accountActor = await resolveAccount(c, event);
    const staffActor =
      accountActor && canAny(accountActor.role, permissions) ? null : await resolveStaff(c, event);
    const guestActor =
      (accountActor && canAny(accountActor.role, permissions)) ||
      (staffActor && canAny(staffActor.role, permissions))
        ? null
        : permissions.includes("guest:participate") || permissions.includes("show:read") || permissions.includes("contest:read")
          ? await resolveGuest(c, event)
          : null;

    const actor = [accountActor, staffActor, guestActor].find(
      (candidate): candidate is Actor => candidate !== null && canAny(candidate.role, permissions)
    );
    if (!actor) throw new ForbiddenError();
    c.set("event", event);
    c.set("actor", actor);
    await next();
  };
}

async function resolveAccount(c: Context<HonoAppEnv>, event: EventRecord): Promise<Actor | null> {
  const user = await getSessionUser(c);
  if (!user) return null;
  if (user.id === event.ownerId) {
    return { role: "OWNER", label: user.name, auth: "account" };
  }
  const member = await c.get("container").events.findMember(event.id, user.id);
  return member ? { role: member.role, label: user.name, auth: "account" } : null;
}

async function resolveStaff(c: Context<HonoAppEnv>, event: EventRecord): Promise<Actor | null> {
  const { secret, events } = c.get("container");
  const token = await verifyToken(
    secret,
    getCookie(c, cookieName("staff", event.id)),
    staffTokenSchema
  );
  if (token?.eventId !== event.id) return null;
  // A replaced or revoked PIN has no matching row id, invalidating old tokens immediately
  const active = (await events.listStaff(event.id)).some((staff) => staff.id === token.staffId);
  return active ? { role: token.role, label: token.role, auth: "pin" } : null;
}

async function resolveGuest(c: Context<HonoAppEnv>, event: EventRecord): Promise<Actor | null> {
  const { secret, guests } = c.get("container");
  const token = await verifyToken(
    secret,
    getCookie(c, cookieName("guest", event.id)),
    guestTokenSchema
  );
  if (token?.eventId !== event.id) return null;
  const guest = await guests.findById(event.id, token.guestId);
  return guest?.deviceId === token.deviceId ? { role: "GUEST", label: guest.name, auth: "guest", guest } : null;
}
