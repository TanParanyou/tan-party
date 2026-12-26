import { Hono, type Context } from "hono";
import {
  bulkEntriesSchema,
  castVoteSchema,
  createCategorySchema,
  entryNameSchema,
  MAX_PHOTO_BYTES,
  revealSchema,
  updateCategorySchema,
  updateEntrySchema,
  type Contest,
  type MyContest
} from "@tan-party/contracts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from "../../domain/errors/domain-error.js";
import { POINTS } from "../../application/game-rules.js";
import { toPlayer, type GuestRecord } from "../../application/ports/repositories.js";
import type { HonoAppEnv } from "../env.js";
import { readBody } from "../http.js";
import { requirePermission } from "../middleware/access.middleware.js";

const everyone = requirePermission("contest:read");
const crew = requirePermission("contest:entries_read");
const reviewer = requirePermission("contest:entries_review");
const control = requirePermission("contest:manage");
const guestOnly = requirePermission("guest:participate");

export const contestRoutes = new Hono<HonoAppEnv>()
  .get("/", everyone, async (c) => {
    const { contest } = c.get("container");
    const eventId = c.get("event").id;
    const [categories, entries] = await Promise.all([
      contest.listCategories(eventId),
      contest.listEntries(eventId, "APPROVED")
    ]);
    return c.json({ categories, entries } satisfies Contest);
  })
  .get("/photos/:photoId", everyone, async (c) => {
    const { contest, photos } = c.get("container");
    const eventId = c.get("event").id;
    const photoId = c.req.param("photoId");
    const entry = await contest.findEntryByPhoto(eventId, photoId);
    const actor = c.get("actor");
    const visible =
      entry?.status === "APPROVED" || actor.role !== "GUEST" || entry?.guestId === actor.guest.id;
    const photo = entry && visible ? await photos.get(eventId, photoId) : null;
    if (!photo) throw new NotFoundError("ไม่พบรูปนี้", "Photo not found");
    return c.body(photo.body, 200, {
      "Content-Type": photo.type,
      "X-Content-Type-Options": "nosniff",
      // Short enough that a hidden photo disappears from phones during the party
      "Cache-Control": "private, max-age=600"
    });
  })

  /* ---------- Guest ---------- */
  .get("/me", guestOnly, async (c) => {
    const { contest } = c.get("container");
    const eventId = c.get("event").id;
    const guest = guestOf(c);
    const [entry, votes] = await Promise.all([
      contest.findEntryByGuest(eventId, guest.id),
      contest.votesOf(eventId, guest.id)
    ]);
    return c.json({ entry, votes } satisfies MyContest);
  })
  .post("/me/entry", guestOnly, async (c) => {
    const { submitEntry } = c.get("container");
    await submitEntry.byGuest(c.get("event").id, guestOf(c), await readPhoto(c));
    await c.get("container").room.notify(c.get("event").id, "contest");
    return c.json({ ok: true }, 201);
  })
  .put("/me/votes", guestOnly, async (c) => {
    const input = await readBody(c, castVoteSchema);
    const { contest, room } = c.get("container");
    const guest = guestOf(c);
    if (!(await contest.castVote(c.get("event").id, guest.id, input))) {
      throw new ConflictError(
        "โหวตไม่สำเร็จ หมวดนี้ปิดแล้วหรือคุณใช้สิทธิ์ครบแล้ว",
        "Vote not counted. This category is closed or you have used all your votes.",
        "VOTE_REJECTED"
      );
    }
    if (input.selected) {
      const key = `vote:${input.categoryId}`;
      await room.award(c.get("event").id, { player: toPlayer(guest), points: POINTS.vote, key });
    }
    return c.json({ ok: true });
  })

  /* ---------- Entries ---------- */
  .get("/entries", crew, async (c) =>
    c.json(await c.get("container").contest.listEntries(c.get("event").id))
  )
  .post("/entries", requirePermission("contest:entries_upload"), async (c) => {
    const name = entryNameSchema.parse(c.req.query("name"));
    await c.get("container").submitEntry.byStaff(c.get("event").id, name, await readPhoto(c));
    await c.get("container").room.notify(c.get("event").id, "contest");
    return c.json({ ok: true }, 201);
  })
  .post("/entries/bulk", reviewer, async (c) => {
    const { ids, status } = await readBody(c, bulkEntriesSchema);
    const { contest, room } = c.get("container");
    const eventId = c.get("event").id;
    const affected = await contest.bulkReviewEntries(eventId, ids, status);
    if (affected > 0) {
      await room.log(eventId, {
        kind: status === "APPROVED" ? "approved" : "rejected",
        text: `${affected}`,
        actor: c.get("actor").label
      });
      await room.notify(eventId, "contest");
    }
    return c.json({ affected });
  })
  .patch("/entries/:entryId", reviewer, async (c) => {
    const input = await readBody(c, updateEntrySchema);
    const { contest, room } = c.get("container");
    const eventId = c.get("event").id;
    const entryId = c.req.param("entryId");
    const patch = {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.name !== undefined ? { name: input.name } : {})
    };
    if (!(await contest.updateEntry(eventId, entryId, patch))) {
      throw new NotFoundError("ไม่พบผู้เข้าประกวดรายนี้", "Entry not found");
    }
    if (input.status) {
      const entry = (await contest.listEntries(eventId)).find(({ id }) => id === entryId);
      await room.log(eventId, {
        kind: input.status === "APPROVED" ? "approved" : "rejected",
        text: entry?.name ?? "",
        actor: c.get("actor").label
      });
    }
    await room.notify(eventId, "contest");
    return c.json({ ok: true });
  })
  .delete("/entries/:entryId", reviewer, async (c) => {
    const { contest, photos, room } = c.get("container");
    const eventId = c.get("event").id;
    const outcome = await contest.deleteEntry(eventId, c.req.param("entryId"));
    if (outcome === "NOT_FOUND") {
      throw new NotFoundError("ไม่พบผู้เข้าประกวดรายนี้", "Entry not found");
    }
    if (outcome === "IN_USE") {
      throw new ConflictError(
        "ลบไม่ได้ เพราะมีคะแนนโหวตแล้ว",
        "This entry already has votes and cannot be deleted",
        "ENTRY_IN_USE"
      );
    }
    await photos.remove(eventId, outcome.photoId);
    await room.notify(eventId, "contest");
    return c.json({ ok: true });
  })

  /* ---------- Categories ---------- */
  .post("/categories", control, async (c) => {
    const input = await readBody(c, createCategorySchema);
    const id = await c.get("container").contest.createCategory(c.get("event").id, input);
    return c.json({ id }, 201);
  })
  // Any change, even an empty one, also puts the category on stage unless showOnStage is false
  .patch("/categories/:categoryId", control, async (c) => {
    const { contest, revealVote } = c.get("container");
    const eventId = c.get("event").id;
    const categoryId = c.req.param("categoryId");
    const { showOnStage, ...patch } = await readBody(c, updateCategorySchema);
    if (!(await contest.updateCategory(eventId, categoryId, patch))) {
      throw new ConflictError(
        "แก้ไขไม่ได้ เพราะหมวดนี้ประกาศผลไปแล้วหรือถูกลบ",
        "This category was already announced or deleted",
        "CATEGORY_LOCKED"
      );
    }
    if (showOnStage === false) return c.json({ ok: true });
    return c.json(await revealVote.show(eventId, categoryId));
  })
  .delete("/categories/:categoryId", control, async (c) => {
    const { contest } = c.get("container");
    if (!(await contest.deleteCategory(c.get("event").id, c.req.param("categoryId")))) {
      throw new ConflictError(
        "ลบไม่ได้ เพราะหมวดนี้มีคนโหวตแล้ว",
        "This category already has votes and cannot be deleted",
        "CATEGORY_IN_USE"
      );
    }
    return c.json({ ok: true });
  })
  .get("/categories/:categoryId/tally", crew, async (c) =>
    c.json(
      await c.get("container").revealVote.tally(c.get("event").id, c.req.param("categoryId"))
    )
  )
  .post("/categories/:categoryId/reveal", control, async (c) => {
    const { step } = await readBody(c, revealSchema);
    const { revealVote } = c.get("container");
    return c.json(await revealVote.reveal(c.get("event").id, c.req.param("categoryId"), step));
  });

function guestOf(c: Context<HonoAppEnv>): GuestRecord {
  const actor = c.get("actor");
  if (actor.role !== "GUEST") throw new ForbiddenError();
  return actor.guest;
}

async function readPhoto(c: Context<HonoAppEnv>): Promise<Uint8Array> {
  // Refuse a huge upload before reading it into memory; the exact size is checked again later
  if (Number(c.req.header("content-length") ?? 0) > MAX_PHOTO_BYTES) {
    throw new ValidationError("รูปใหญ่เกิน 2 MB", "The photo is larger than 2 MB", "INVALID_PHOTO");
  }
  return new Uint8Array(await c.req.arrayBuffer());
}
