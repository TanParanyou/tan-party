import { Hono, type Context } from "hono";
import {
  cloneEventSchema,
  createEventSchema,
  createGuestSchema,
  createPrizeSchema,
  importGuestsSchema,
  redrawSchema,
  runDrawSchema,
  setCheckinSchema,
  setClaimedSchema,
  socketRoleSchema,
  staffRoleSchema,
  updateEventSchema,
  type EventAccess,
  type EventDetail,
  type EventSummaryReport,
  type ImportResult,
  type IssuedPin,
  type SocketRole
} from "@tan-party/contracts";
import { z } from "zod";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError
} from "../../domain/errors/domain-error.js";
import { createEventCode, createPin, hmac, signToken, verifyToken } from "../../application/utils/crypto.js";
import { toPlayer } from "../../application/ports/repositories.js";
import type { HonoAppEnv } from "../env.js";
import { readBody, readImage, sendFile } from "../http.js";
import { requireEventRole, requireOrganizer } from "../middleware/access.middleware.js";
import { toPublicEvent } from "./public.routes.js";

const STAGE_NAMES = 40;
const WS_TICKET_TTL_SECONDS = 60;
const wsTicketPayloadSchema = z.object({
  kind: z.literal("ws"),
  eventId: z.string(),
  role: socketRoleSchema,
  player: z
    .object({ id: z.string(), name: z.string(), table: z.string().nullable(), department: z.string().nullable() })
    .optional()
});

const admin = requireEventRole("ADMIN");
const control = requireEventRole("ADMIN", "MC");
const desk = requireEventRole("ADMIN", "CHECKIN");
const handOver = requireEventRole("ADMIN", "MC", "CHECKIN");
const crew = requireEventRole("ADMIN", "MC", "MODERATOR", "CHECKIN");
const everyone = requireEventRole("ADMIN", "MC", "MODERATOR", "CHECKIN", "GUEST");

export const eventsRoutes = new Hono<HonoAppEnv>()
  .get("/", requireOrganizer, async (c) =>
    c.json(await c.get("container").events.listByOwner(c.get("userId")))
  )
  .post("/", requireOrganizer, async (c) => {
    const input = await readBody(c, createEventSchema);
    const event = {
      ...input,
      wallMode: "PRE_APPROVE" as const,
      logoId: null,
      isRehearsal: false,
      id: crypto.randomUUID(),
      code: createEventCode(),
      ownerId: c.get("userId"),
      createdAt: new Date()
    };
    await c.get("container").events.create(event);
    return c.json(toPublicEvent(event), 201);
  })

  .get("/:eventId", admin, async (c) => {
    const { events, guests } = c.get("container");
    const event = c.get("event");
    const [counts, staff] = await Promise.all([guests.counts(event.id), events.listStaff(event.id)]);
    return c.json({
      ...toPublicEvent(event),
      createdAt: event.createdAt.toISOString(),
      guestCount: counts.total,
      checkedInCount: counts.checkedIn,
      staffRoles: staff.map((row) => row.role)
    } satisfies EventDetail);
  })
  .patch("/:eventId", admin, async (c) => {
    await c.get("container").events.update(c.get("event").id, await readBody(c, updateEventSchema));
    return c.json({ ok: true });
  })
  .post("/:eventId/clone", admin, async (c) => {
    const { rehearsal } = await readBody(c, cloneEventSchema);
    const event = await c.get("container").cloneEvent.execute(c.get("event"), rehearsal);
    return c.json(toPublicEvent(event), 201);
  })
  .delete("/:eventId", admin, async (c) => {
    const event = c.get("event");
    if (!event.isRehearsal) {
      throw new ConflictError(
        "ลบได้เฉพาะงานซ้อม",
        "Only a rehearsal can be deleted",
        "NOT_A_REHEARSAL"
      );
    }
    const { events, room, logoFiles } = c.get("container");
    await events.remove(event.id);
    await Promise.all([room.destroy(event.id), logoFiles.removeEvent(event.id)]);
    return c.json({ ok: true });
  })
  .get("/:eventId/summary", admin, async (c) => {
    const { guests, draws, live, room } = c.get("container");
    const eventId = c.get("event").id;
    const [counts, history, scores, games, photos] = await Promise.all([
      guests.counts(eventId),
      draws.history(eventId),
      room.scores(eventId),
      live.listResults(eventId),
      live.listWallPhotos(eventId)
    ]);
    return c.json({ guests: counts, winners: history.winners, scores, games, photos } satisfies EventSummaryReport);
  })
  .put("/:eventId/logo", admin, async (c) => {
    const { events, logoFiles } = c.get("container");
    const event = c.get("event");
    const { bytes, type } = await readImage(c);
    const logoId = crypto.randomUUID();
    await logoFiles.put(event.id, logoId, bytes, type);
    await events.setLogo(event.id, logoId);
    if (event.logoId) await logoFiles.remove(event.id, event.logoId);
    return c.json({ ok: true });
  })
  .delete("/:eventId/logo", admin, async (c) => {
    const { events, logoFiles } = c.get("container");
    const event = c.get("event");
    await events.setLogo(event.id, null);
    if (event.logoId) await logoFiles.remove(event.id, event.logoId);
    return c.json({ ok: true });
  })
  .post("/:eventId/pins/:role", admin, async (c) => {
    const { events, room, secret } = c.get("container");
    const event = c.get("event");
    const role = staffRoleSchema.parse(c.req.param("role"));
    const pin = createPin();
    await events.replaceStaffPin(
      event.id,
      role,
      await hmac(secret, `${event.id}:${pin}`),
      c.get("actor").label
    );
    if (role === "MC") await room.disconnectControl(event.id);
    return c.json({ role, pin } satisfies IssuedPin, 201);
  })

  /* ---------- Who am I in this event ---------- */
  .get("/:eventId/access", crew, async (c) =>
    c.json({
      event: toPublicEvent(c.get("event")),
      role: c.get("actor").role,
      guest: null,
      wins: []
    } satisfies EventAccess)
  )
  .get("/:eventId/me", requireEventRole("GUEST"), async (c) => {
    const actor = c.get("actor");
    if (actor.role !== "GUEST") throw new UnauthorizedError();
    const { deviceId: _device, ...guest } = actor.guest;
    return c.json({
      event: toPublicEvent(c.get("event")),
      role: "GUEST",
      guest,
      wins: await c.get("container").draws.winsOf(c.get("event").id, guest.id)
    } satisfies EventAccess);
  })

  /* ---------- Guests ---------- */
  .get("/:eventId/guests", desk, async (c) =>
    c.json(await c.get("container").guests.list(c.get("event").id))
  )
  .get("/:eventId/departments", control, async (c) =>
    c.json(await c.get("container").guests.departments(c.get("event").id))
  )
  .get("/:eventId/stage-names", crew, async (c) =>
    c.json(await c.get("container").guests.sampleNames(c.get("event").id, STAGE_NAMES))
  )
  .post("/:eventId/guests", desk, async (c) => {
    const { guests, room } = c.get("container");
    const eventId = c.get("event").id;
    const input = await readBody(c, createGuestSchema);
    const created = await guests.createOne(eventId, input);
    if (!created) {
      throw new ConflictError(
        "รหัสแขกนี้ซ้ำในงานแล้ว",
        "A guest with this code already exists",
        "DUPLICATE_GUEST_CODE"
      );
    }
    if (input.checkedIn) {
      await room.log(eventId, { kind: "checkin", text: created.name, actor: c.get("actor").label });
    }
    await publishCounts(c);
    return c.json(created, 201);
  })
  .post("/:eventId/guests/import", admin, async (c) => {
    const { guests } = c.get("container");
    const eventId = c.get("event").id;
    const { rows } = await readBody(c, importGuestsSchema);
    await guests.importRows(eventId, rows);
    const { total } = await publishCounts(c);
    return c.json({ received: rows.length, total } satisfies ImportResult);
  })
  .put("/:eventId/guests/:guestId/checkin", desk, async (c) => {
    const { checkedIn } = await readBody(c, setCheckinSchema);
    const { guests, room } = c.get("container");
    const eventId = c.get("event").id;
    if (!(await guests.setCheckin(eventId, c.req.param("guestId"), checkedIn))) throw guestNotFound();
    if (checkedIn) {
      const guest = await guests.findById(eventId, c.req.param("guestId"));
      await room.log(eventId, { kind: "checkin", text: guest?.name ?? "", actor: c.get("actor").label });
    }
    await publishCounts(c);
    return c.json({ ok: true });
  })
  .delete("/:eventId/guests/:guestId/device", desk, async (c) => {
    const found = await c
      .get("container")
      .guests.resetDevice(c.get("event").id, c.req.param("guestId"), c.get("actor").label);
    if (!found) throw guestNotFound();
    return c.json({ ok: true });
  })

  /* ---------- Lucky draw ---------- */
  .get("/:eventId/prizes", control, async (c) =>
    c.json(await c.get("container").draws.listPrizes(c.get("event").id))
  )
  .post("/:eventId/prizes", control, async (c) => {
    const prize = await readBody(c, createPrizeSchema);
    const id = await c.get("container").draws.createPrize(c.get("event").id, prize);
    return c.json({ id }, 201);
  })
  .delete("/:eventId/prizes/:prizeId", control, async (c) => {
    const { draws, prizeFiles } = c.get("container");
    const eventId = c.get("event").id;
    const prize = await draws.findPrize(eventId, c.req.param("prizeId"));
    const deleted = await draws.deletePrize(eventId, c.req.param("prizeId"));
    if (!deleted) {
      throw new ConflictError(
        "ลบไม่ได้ เพราะรางวัลนี้มีผลการจับแล้ว",
        "This prize already has draw results and cannot be deleted",
        "PRIZE_IN_USE"
      );
    }
    if (prize?.photoId) await prizeFiles.remove(eventId, prize.photoId);
    return c.json({ ok: true });
  })
  .put("/:eventId/prizes/:prizeId/photo", control, async (c) => {
    const { draws, prizeFiles } = c.get("container");
    const eventId = c.get("event").id;
    const { bytes, type } = await readImage(c);
    const photoId = crypto.randomUUID();
    await prizeFiles.put(eventId, photoId, bytes, type);
    const saved = await draws.setPrizePhoto(eventId, c.req.param("prizeId"), photoId);
    const unused = saved ? saved.previous : photoId;
    if (unused) await prizeFiles.remove(eventId, unused);
    if (!saved) throw new NotFoundError("ไม่พบรางวัลนี้", "Prize not found");
    return c.json({ ok: true });
  })
  .get("/:eventId/prize-photos/:photoId", everyone, async (c) =>
    sendFile(c, await c.get("container").prizeFiles.get(c.get("event").id, c.req.param("photoId")))
  )
  .get("/:eventId/winners", handOver, async (c) =>
    c.json((await c.get("container").draws.history(c.get("event").id)).winners)
  )
  .put("/:eventId/winners/:winnerId/claim", handOver, async (c) => {
    const { claimed } = await readBody(c, setClaimedSchema);
    const { draws } = c.get("container");
    if (!(await draws.setClaimed(c.get("event").id, c.req.param("winnerId"), claimed, c.get("actor").label))) {
      throw new NotFoundError("ไม่พบผู้โชคดีรายนี้ หรือสละสิทธิ์ไปแล้ว", "Winner not found or already forfeited");
    }
    return c.json({ ok: true });
  })
  .get("/:eventId/draws", control, async (c) =>
    c.json(await c.get("container").draws.history(c.get("event").id))
  )
  .post("/:eventId/draws", control, async (c) => {
    const input = await readBody(c, runDrawSchema);
    const result = await c
      .get("container")
      .runDraw.draw(c.get("event").id, input, c.get("actor").label);
    return c.json(result, 201);
  })
  .post("/:eventId/winners/:winnerId/redraw", control, async (c) => {
    const input = await readBody(c, redrawSchema);
    const result = await c
      .get("container")
      .runDraw.redraw(c.get("event").id, c.req.param("winnerId"), input, c.get("actor").label);
    return c.json({ result });
  })

  /* ---------- Realtime ---------- */
  .post("/:eventId/ws-ticket/console", crew, (c) => {
    const { role } = c.get("actor");
    return issueTicket(c, role === "ADMIN" || role === "MC" ? "CONTROL" : "STAFF");
  })
  .post("/:eventId/ws-ticket/stage", crew, (c) => issueTicket(c, "STAGE"))
  .post("/:eventId/ws-ticket/guest", requireEventRole("GUEST"), (c) => issueTicket(c, "GUEST"))
  // Browsers connect straight to the Worker (Vercel cannot proxy WebSockets) where our
  // cookies are absent, so a short-lived signed ticket carries the role instead.
  .get("/:eventId/ws", async (c) => {
    const { room, secret } = c.get("container");
    const ticket = await verifyToken(secret, c.req.query("ticket"), wsTicketPayloadSchema);
    if (ticket?.eventId !== c.req.param("eventId") || c.req.header("upgrade") !== "websocket") {
      throw new UnauthorizedError();
    }
    return room.connect(ticket.eventId, c.req.raw, ticket.role, ticket.player);
  });

async function issueTicket(c: Context<HonoAppEnv>, role: SocketRole): Promise<Response> {
  const actor = c.get("actor");
  const player = actor.role === "GUEST" ? toPlayer(actor.guest) : undefined;
  const payload = { kind: "ws", eventId: c.get("event").id, role, player };
  return c.json({
    ticket: await signToken(c.get("container").secret, payload, WS_TICKET_TTL_SECONDS)
  });
}

async function publishCounts(c: Context<HonoAppEnv>) {
  const { guests, room } = c.get("container");
  const eventId = c.get("event").id;
  const counts = await guests.counts(eventId);
  await room.publishCounts(eventId, counts);
  return counts;
}

const guestNotFound = () => new NotFoundError("ไม่พบแขกรายนี้", "Guest not found");
