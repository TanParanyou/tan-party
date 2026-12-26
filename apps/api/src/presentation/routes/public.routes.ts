import { Hono } from "hono";
import {
  eventCodeSchema,
  joinEventSchema,
  staffLoginSchema,
  type PublicEvent,
  type StaffLoginResult
} from "@tan-party/contracts";
import {
  ForbiddenError,
  NotFoundError,
  TooManyAttemptsError,
  UnauthorizedError
} from "../../domain/errors/domain-error.js";
import type { EventRecord } from "../../application/ports/repositories.js";
import { hmac } from "../../application/utils/crypto.js";
import type { HonoAppEnv } from "../env.js";
import { clientIp, readBody, sendFile } from "../http.js";
import { grantAccess, revokeAccess } from "../middleware/access.middleware.js";

const PIN_ATTEMPTS = 10;

export const toPublicEvent = ({
  ownerId: _o,
  blockedWords: _b,
  createdAt: _c,
  ...event
}: EventRecord): PublicEvent => event;

/** Reachable with only the event code: finding the event, checking in, and staff PIN login. */
export const publicRoutes = new Hono<HonoAppEnv>()
  .use("/:code/*", async (c, next) => {
    const code = eventCodeSchema.safeParse(c.req.param("code"));
    const event = code.success ? await c.get("container").events.findByCode(code.data) : null;
    if (!event) throw new NotFoundError("ไม่พบงานจากรหัสนี้", "No event matches this code");
    c.set("event", event);
    await next();
  })

  .get("/:code", (c) => c.json(toPublicEvent(c.get("event"))))

  // The logo is on every screen before anyone signs in
  .get("/:code/logo", async (c) => {
    const event = c.get("event");
    const file = event.logoId ? await c.get("container").logoFiles.get(event.id, event.logoId) : null;
    return sendFile(c, file, "public, max-age=600");
  })

  .get("/:code/guests", async (c) => {
    const event = c.get("event");
    if (event.checkinMode !== "NAME") throw new ForbiddenError();
    const query = c.req.query("q")?.trim() ?? "";
    // Two characters minimum, so the full guest list cannot be read in one request
    if (query.length < 2) return c.json([]);
    return c.json(await c.get("container").guests.search(event.id, query));
  })

  .post("/:code/join", async (c) => {
    const event = c.get("event");
    const input = await readBody(c, joinEventSchema);
    const joined = await c.get("container").joinEvent.execute(event, input, clientIp(c));
    await grantAccess(c, { kind: "guest", eventId: event.id, ...joined });
    return c.json({ eventId: event.id }, 201);
  })

  .post("/:code/staff-login", async (c) => {
    const { events, room, secret } = c.get("container");
    const event = c.get("event");
    const { pin } = await readBody(c, staffLoginSchema);
    const attemptKey = `pin:${clientIp(c)}`;
    if (!(await room.allowAttempt(event.id, attemptKey, PIN_ATTEMPTS))) {
      throw new TooManyAttemptsError();
    }
    const staff = await events.findStaffByPin(event.id, await hmac(secret, `${event.id}:${pin}`));
    if (!staff) throw new UnauthorizedError("PIN ไม่ถูกต้อง", "Incorrect PIN", "INVALID_PIN");
    await room.refundAttempt(event.id, attemptKey);
    await grantAccess(c, { kind: "staff", eventId: event.id, staffId: staff.id, role: staff.role });
    await room.log(event.id, { kind: "staff_in", text: staff.role });
    return c.json({ eventId: event.id, role: staff.role } satisfies StaffLoginResult);
  })

  .post("/:code/staff-logout", (c) => {
    revokeAccess(c, "staff", c.get("event").id);
    return c.json({ ok: true });
  });
