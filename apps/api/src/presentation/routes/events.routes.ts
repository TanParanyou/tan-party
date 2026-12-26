import { Hono, type Context } from "hono";
import {
  addEventMemberSchema,
  bulkGuestsSchema,
  can,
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
  updateEventMemberSchema,
  updateEventSchema,
  updateGuestSchema,
  updatePrizeSchema,
  type BulkGuestsResult,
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
  ForbiddenError,
  NotFoundError,
  UnauthorizedError
} from "../../domain/errors/domain-error.js";
import { createEventCode, createPin, hmac, signToken, verifyToken } from "../../application/utils/crypto.js";
import { toPlayer } from "../../application/ports/repositories.js";
import type { HonoAppEnv } from "../env.js";
import { readBody, readImage, sendFile } from "../http.js";
import { requireOrganizer, requirePermission } from "../middleware/access.middleware.js";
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

const viewAdmin = requirePermission("event:view_admin");
const updateSettings = requirePermission("event:update_settings");
const manageTeam = requirePermission("event:manage_team");
const clonePerm = requirePermission("event:clone");
const deletePerm = requirePermission("event:delete");
const viewSummary = requirePermission("event:view_summary");
const readGuests = requirePermission("guests:read");
const createGuest = requirePermission("guests:create");
const updateGuest = requirePermission("guests:update");
const deleteGuest = requirePermission("guests:delete");
const bulkGuests = requirePermission("guests:checkin", "guests:delete");
const importGuests = requirePermission("guests:import");
const checkinGuest = requirePermission("guests:checkin");
const resetDevice = requirePermission("guests:reset_device");
const drawManage = requirePermission("draw:manage");
const handOver = requirePermission("prizes:handover");
const stageView = requirePermission("stage:view");
const showRead = requirePermission("show:read");
const guestOnly = requirePermission("guest:participate");

export const eventsRoutes = new Hono<HonoAppEnv>()
  .get("/", requireOrganizer, async (c) =>
    c.json(await c.get("container").events.listForUser(c.get("userId")))
  )
  .post("/", requireOrganizer, async (c) => {
    const input = await readBody(c, createEventSchema);
    const event = {
      ...input,
      wallMode: "PRE_APPROVE" as const,
      blockedWords: [] as string[],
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

  .get("/:eventId", viewAdmin, async (c) => {
    const { events, guests } = c.get("container");
    const event = c.get("event");
    const [counts, staff] = await Promise.all([guests.counts(event.id), events.listStaff(event.id)]);
    return c.json({
      ...toPublicEvent(event),
      createdAt: event.createdAt.toISOString(),
      guestCount: counts.total,
      checkedInCount: counts.checkedIn,
      myRole: c.get("actor").role,
      staffRoles: staff.map((row) => row.role),
      blockedWords: event.blockedWords
    } satisfies EventDetail);
  })
  .patch("/:eventId", updateSettings, async (c) => {
    await c
      .get("container")
      .events.update(c.get("event").id, await readBody(c, updateEventSchema), c.get("actor").label);
    return c.json({ ok: true });
  })
  .get("/:eventId/audit", viewAdmin, async (c) =>
    c.json(await c.get("container").events.listAudit(c.get("event").id))
  )
  .post("/:eventId/clone", clonePerm, async (c) => {
    const { rehearsal } = await readBody(c, cloneEventSchema);
    const event = await c.get("container").cloneEvent.execute(c.get("event"), rehearsal);
    return c.json(toPublicEvent(event), 201);
  })
  .delete("/:eventId", deletePerm, async (c) => {
    const event = c.get("event");
    if (!event.isRehearsal) {
      const confirmCode = c.req.query("confirmCode")?.trim().toUpperCase();
      if (confirmCode !== event.code) {
        throw new ConflictError(
          "ยืนยันรหัสงานก่อนลบงานจริง",
          "Provide matching event code to delete a live event",
          "CONFIRM_CODE_REQUIRED"
        );
      }
    }
    const { events, room, logoFiles } = c.get("container");
    await events.remove(event.id);
    await Promise.all([room.destroy(event.id), logoFiles.removeEvent(event.id)]);
    return c.json({ ok: true });
  })
  .get("/:eventId/summary", viewSummary, async (c) => {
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
  .put("/:eventId/logo", updateSettings, async (c) => {
    const { events, logoFiles } = c.get("container");
    const event = c.get("event");
    const { bytes, type } = await readImage(c);
    const logoId = crypto.randomUUID();
    await logoFiles.put(event.id, logoId, bytes, type);
    await events.setLogo(event.id, logoId);
    if (event.logoId) await logoFiles.remove(event.id, event.logoId);
    return c.json({ ok: true });
  })
  .delete("/:eventId/logo", updateSettings, async (c) => {
    const { events, logoFiles } = c.get("container");
    const event = c.get("event");
    await events.setLogo(event.id, null);
    if (event.logoId) await logoFiles.remove(event.id, event.logoId);
    return c.json({ ok: true });
  })
  .post("/:eventId/pins/:role", manageTeam, async (c) => {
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
  .delete("/:eventId/pins/:role", manageTeam, async (c) => {
    const { events, room } = c.get("container");
    const event = c.get("event");
    const role = staffRoleSchema.parse(c.req.param("role"));
    const revoked = await events.revokeStaffPin(event.id, role, c.get("actor").label);
    if (!revoked) throw new NotFoundError("ไม่พบ PIN ของบทบาทนี้", "No active PIN for this role");
    if (role === "MC") await room.disconnectControl(event.id);
    return c.json({ ok: true });
  })

  /* ---------- Team members (RBAC) ---------- */
  .get("/:eventId/members", viewAdmin, async (c) => {
    const team = await c.get("container").events.getTeam(c.get("event").id);
    if (!team) throw new NotFoundError("ไม่พบงานนี้", "Event not found");
    return c.json(team);
  })
  .post("/:eventId/members", manageTeam, async (c) => {
    const { events } = c.get("container");
    const event = c.get("event");
    const input = await readBody(c, addEventMemberSchema);
    const user = await events.findUserByEmail(input.email);
    if (!user) {
      throw new NotFoundError(
        "ไม่พบบัญชีผู้ใช้จากอีเมลนี้ ให้เจ้าตัวสมัครบัญชีก่อน",
        "No registered account matches this email",
        "USER_NOT_FOUND"
      );
    }
    if (user.id === event.ownerId) {
      throw new ConflictError(
        "ผู้ใช้นี้เป็นเจ้าของงานอยู่แล้ว",
        "This user is already the event owner",
        "ALREADY_OWNER"
      );
    }
    const added = await events.addMember(event.id, user.id, user.name, input.role, c.get("actor").label);
    if (!added) {
      throw new ConflictError(
        "ผู้ใช้นี้อยู่ในทีมงานแล้ว",
        "This user is already a member of this event",
        "ALREADY_MEMBER"
      );
    }
    return c.json({ userId: user.id, role: input.role }, 201);
  })
  .patch("/:eventId/members/:userId", manageTeam, async (c) => {
    const input = await readBody(c, updateEventMemberSchema);
    const updated = await c
      .get("container")
      .events.updateMemberRole(c.get("event").id, c.req.param("userId"), input.role, c.get("actor").label);
    if (!updated) throw new NotFoundError("ไม่พบสมาชิกคนนี้ในทีม", "Member not found");
    return c.json({ ok: true });
  })
  .delete("/:eventId/members/:userId", manageTeam, async (c) => {
    const removed = await c
      .get("container")
      .events.removeMember(c.get("event").id, c.req.param("userId"), c.get("actor").label);
    if (!removed) throw new NotFoundError("ไม่พบสมาชิกคนนี้ในทีม", "Member not found");
    return c.json({ ok: true });
  })

  /* ---------- Who am I in this event ---------- */
  .get("/:eventId/access", stageView, async (c) =>
    c.json({
      event: toPublicEvent(c.get("event")),
      role: c.get("actor").role,
      guest: null,
      wins: []
    } satisfies EventAccess)
  )
  .get("/:eventId/me", guestOnly, async (c) => {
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
  .get("/:eventId/guests", readGuests, async (c) =>
    c.json(await c.get("container").guests.list(c.get("event").id))
  )
  .get("/:eventId/departments", drawManage, async (c) =>
    c.json(await c.get("container").guests.departments(c.get("event").id))
  )
  .get("/:eventId/stage-names", stageView, async (c) =>
    c.json(await c.get("container").guests.sampleNames(c.get("event").id, STAGE_NAMES))
  )
  .post("/:eventId/guests", createGuest, async (c) => {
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
  .post("/:eventId/guests/import", importGuests, async (c) => {
    const { guests } = c.get("container");
    const eventId = c.get("event").id;
    const { rows } = await readBody(c, importGuestsSchema);
    await guests.importRows(eventId, rows);
    const { total } = await publishCounts(c);
    return c.json({ received: rows.length, total } satisfies ImportResult);
  })
  .post("/:eventId/guests/bulk", bulkGuests, async (c) => {
    const input = await readBody(c, bulkGuestsSchema);
    const required = input.action === "DELETE" ? "guests:delete" : "guests:checkin";
    if (!can(c.get("actor").role, required)) throw new ForbiddenError();
    const { guests } = c.get("container");
    const eventId = c.get("event").id;
    let result: BulkGuestsResult;
    if (input.action === "DELETE") {
      result = await guests.bulkDelete(eventId, input.ids, c.get("actor").label);
    } else {
      const affected = await guests.bulkCheckin(eventId, input.ids, input.action === "CHECKIN");
      result = { affected, skipped: 0 };
    }
    await publishCounts(c);
    return c.json(result);
  })
  .patch("/:eventId/guests/:guestId", updateGuest, async (c) => {
    const input = await readBody(c, updateGuestSchema);
    const outcome = await c
      .get("container")
      .guests.update(c.get("event").id, c.req.param("guestId"), input, c.get("actor").label);
    if (outcome === "NOT_FOUND") throw guestNotFound();
    if (outcome === "DUPLICATE_CODE") {
      throw new ConflictError(
        "รหัสแขกนี้ซ้ำในงานแล้ว",
        "A guest with this code already exists",
        "DUPLICATE_GUEST_CODE"
      );
    }
    return c.json({ ok: true });
  })
  .delete("/:eventId/guests/:guestId", deleteGuest, async (c) => {
    const outcome = await c
      .get("container")
      .guests.remove(c.get("event").id, c.req.param("guestId"), c.get("actor").label);
    if (outcome === "NOT_FOUND") throw guestNotFound();
    if (outcome === "IN_USE") {
      throw new ConflictError(
        "ลบไม่ได้ เพราะแขกคนนี้มีกิจกรรมในงานแล้ว",
        "This guest already has activity in this event and cannot be deleted",
        "GUEST_IN_USE"
      );
    }
    await publishCounts(c);
    return c.json({ ok: true });
  })
  .put("/:eventId/guests/:guestId/checkin", checkinGuest, async (c) => {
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
  .delete("/:eventId/guests/:guestId/device", resetDevice, async (c) => {
    const found = await c
      .get("container")
      .guests.resetDevice(c.get("event").id, c.req.param("guestId"), c.get("actor").label);
    if (!found) throw guestNotFound();
    return c.json({ ok: true });
  })

  /* ---------- Lucky draw ---------- */
  .get("/:eventId/prizes", drawManage, async (c) =>
    c.json(await c.get("container").draws.listPrizes(c.get("event").id))
  )
  .post("/:eventId/prizes", drawManage, async (c) => {
    const prize = await readBody(c, createPrizeSchema);
    const id = await c.get("container").draws.createPrize(c.get("event").id, prize);
    return c.json({ id }, 201);
  })
  .patch("/:eventId/prizes/:prizeId", drawManage, async (c) => {
    const prize = await readBody(c, updatePrizeSchema);
    const outcome = await c
      .get("container")
      .draws.updatePrize(c.get("event").id, c.req.param("prizeId"), prize);
    if (outcome === "NOT_FOUND") throw new NotFoundError("ไม่พบรางวัลนี้", "Prize not found");
    if (outcome === "QUANTITY_BELOW_WON") {
      throw new ConflictError(
        "ลดจำนวนต่ำกว่าผู้โชคดีที่จับไปแล้วไม่ได้",
        "Quantity cannot be less than the number of prizes already won",
        "QUANTITY_BELOW_WON"
      );
    }
    return c.json({ ok: true });
  })
  .delete("/:eventId/prizes/:prizeId", drawManage, async (c) => {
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
  .put("/:eventId/prizes/:prizeId/photo", drawManage, async (c) => {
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
  .get("/:eventId/prize-photos/:photoId", showRead, async (c) =>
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
  .get("/:eventId/draws", drawManage, async (c) =>
    c.json(await c.get("container").draws.history(c.get("event").id))
  )
  .post("/:eventId/draws", drawManage, async (c) => {
    const input = await readBody(c, runDrawSchema);
    const result = await c
      .get("container")
      .runDraw.draw(c.get("event").id, input, c.get("actor").label);
    return c.json(result, 201);
  })
  .post("/:eventId/winners/:winnerId/redraw", drawManage, async (c) => {
    const input = await readBody(c, redrawSchema);
    const result = await c
      .get("container")
      .runDraw.redraw(c.get("event").id, c.req.param("winnerId"), input, c.get("actor").label);
    return c.json({ result });
  })

  /* ---------- Realtime ---------- */
  .post("/:eventId/ws-ticket/console", stageView, (c) => {
    const { role } = c.get("actor");
    return issueTicket(c, can(role, "stage:control") ? "CONTROL" : "STAFF");
  })
  .post("/:eventId/ws-ticket/stage", stageView, (c) => issueTicket(c, "STAGE"))
  .post("/:eventId/ws-ticket/guest", guestOnly, (c) => issueTicket(c, "GUEST"))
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
