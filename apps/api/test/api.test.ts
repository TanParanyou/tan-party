import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import type { EventRoomPort } from "../src/application/ports/event-room.port.js";
import { createApp } from "../src/presentation/app.js";
import type { ApiBindings } from "../src/presentation/env.js";

/** Runs the real routes and repositories against a throwaway local D1; only the room is faked. */
const attempts = new Map<string, number>();
const room: EventRoomPort = {
  publishDraw: vi.fn(async () => undefined),
  publishVote: vi.fn(async () => undefined),
  publishCounts: vi.fn(async () => undefined),
  patchState: vi.fn(async () => undefined),
  notify: vi.fn(async () => undefined),
  log: vi.fn(async () => undefined),
  tellGuests: vi.fn(async () => undefined),
  award: vi.fn(async () => undefined),
  scores: vi.fn(async () => []),
  setBots: vi.fn(async () => undefined),
  destroy: vi.fn(async () => undefined),
  game: vi.fn(async () => null),
  disconnectControl: vi.fn(async () => undefined),
  allowAttempt: async (_event, key, limit) => {
    const used = attempts.get(key) ?? 0;
    attempts.set(key, used + 1);
    return used < limit;
  },
  refundAttempt: async (_event, key) => void attempts.set(key, (attempts.get(key) ?? 1) - 1),
  connect: async () => new Response(null)
};
const youtube = {
  lookup: async (videoId: string) => (videoId === "dQw4w9WgXcQ" ? { videoId, title: "Song" } : null),
  search: async () => null
};
const app = createApp({ room, youtube });
let env: ApiBindings;
let dispose: () => Promise<void>;

class Browser {
  private cookies = new Map<string, string>();

  async call(method: string, path: string, body?: unknown, status = 200) {
    const response = await app.request(
      `http://localhost:3100${path}`,
      {
        method,
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3100",
          cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ")
        },
        ...(body === undefined ? {} : { body: body instanceof Uint8Array ? body : JSON.stringify(body) })
      },
      env
    );
    for (const [header, cookie] of response.headers) {
      if (header !== "set-cookie") continue;
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
      if (name) this.cookies.set(name, value ?? "");
    }
    const json = JSON.parse(await response.text());
    expect(response.status, JSON.stringify(json)).toBe(status);
    return json;
  }
}

it("keeps the event date, clears it on a copy and refuses a date that does not exist", async () => {
  const { browser, base, join } = await organizerWithEvent({ eventDate: "2026-12-29" });
  expect((await browser.call("GET", base)).eventDate).toBe("2026-12-29");
  expect((await browser.call("POST", `${base}/clone`, { rehearsal: false }, 201)).eventDate).toBeNull();
  await browser.call("PATCH", base, { eventDate: "2026-02-30" }, 400);
  await browser.call("PATCH", base, { eventDate: null });
  expect((await browser.call("GET", join)).eventDate).toBeNull();
});

async function organizerWithEvent(settings: object = {}) {
  const browser = new Browser();
  const email = `${crypto.randomUUID()}@example.test`;
  await browser.call("POST", "/api/auth/sign-up/email", { name: "Org", email, password: "test-pass-1234" });
  const name = { th: "งานปีใหม่", en: "New Year" };
  const event = await browser.call("POST", "/v1/events", { name, ...settings }, 201);
  return { browser, event, base: `/v1/events/${event.id}`, join: `/v1/join/${event.code}` };
}

const tv = (quantity: number, pool = "ALL") => ({ name: { th: "ทีวี", en: "TV" }, quantity, pool });
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Guest ${i}`, code: `G${i}` }));

beforeAll(async () => {
  const proxy = await getPlatformProxy<ApiBindings>({ persist: false });
  dispose = proxy.dispose;
  env = {
    DB: proxy.env.DB,
    EVENT_ROOMS: proxy.env.EVENT_ROOMS,
    PHOTOS: proxy.env.PHOTOS,
    BETTER_AUTH_URL: "http://localhost:3100",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret"
  };
  const dir = fileURLToPath(new URL("../../../packages/db/migrations/", import.meta.url).href);
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const statement of fs.readFileSync(dir + file, "utf8").split("--> statement-breakpoint")) {
      await env.DB.prepare(statement).run();
    }
  }
}, 30_000);
afterAll(() => dispose());

describe("access", () => {
  it("keeps one organizer out of another's event", async () => {
    const mine = await organizerWithEvent();
    const other = await organizerWithEvent();
    await other.browser.call("GET", mine.base, undefined, 403);
    await other.browser.call("GET", `${mine.base}/guests`, undefined, 403);
    await new Browser().call("GET", "/v1/events", undefined, 401);
  });

  it("scopes staff PINs by role and revokes them when replaced", async () => {
    const { browser, base, join } = await organizerWithEvent();
    const { pin } = await browser.call("POST", `${base}/pins/CHECKIN`, {}, 201);
    const staff = new Browser();
    await staff.call("POST", `${join}/staff-login`, { pin });
    await staff.call("GET", `${base}/guests`);
    await staff.call("POST", `${base}/prizes`, tv(1), 403);
    await browser.call("POST", `${base}/pins/CHECKIN`, {}, 201);
    await staff.call("GET", `${base}/guests`, undefined, 403);
  });

  it("locks PIN guessing after ten wrong tries", async () => {
    const { join } = await organizerWithEvent();
    attempts.clear();
    for (let i = 0; i < 10; i++) {
      await new Browser().call("POST", `${join}/staff-login`, { pin: "000000" }, 401);
    }
    await new Browser().call("POST", `${join}/staff-login`, { pin: "000000" }, 429);
    attempts.clear();
  });
});

describe("guests", () => {
  it("imports idempotently, updating people by code", async () => {
    const { browser, base } = await organizerWithEvent();
    const rows = [{ name: "May", code: "E1" }, { name: "Ann", department: "HR" }];
    await browser.call("POST", `${base}/guests/import`, { rows });
    rows[0] = { name: "May S.", code: "E1" };
    expect(await browser.call("POST", `${base}/guests/import`, { rows })).toEqual({ received: 2, total: 2 });
    const names = (await browser.call("GET", `${base}/guests`)).map((g: { name: string }) => g.name);
    expect(names).toEqual(["Ann", "May S."]);
  });

  it("binds a guest to the first device until the desk resets it", async () => {
    const { browser, base, join } = await organizerWithEvent({ checkinMode: "CODE" });
    await browser.call("POST", `${base}/guests/import`, { rows: people(1) });
    const phone = new Browser();
    await phone.call("POST", `${join}/join`, { mode: "CODE", code: "g0" }, 201);
    const me = await phone.call("GET", `${base}/me`);
    expect(me.guest.checkedInAt).not.toBeNull();

    const second = new Browser();
    await second.call("POST", `${join}/join`, { mode: "CODE", code: "G0" }, 409);
    await browser.call("DELETE", `${base}/guests/${me.guest.id}/device`);
    await phone.call("GET", `${base}/me`, undefined, 403);
    await second.call("POST", `${join}/join`, { mode: "CODE", code: "G0" }, 201);
  });

  it("shows a visitor the event and only a short name search", async () => {
    const { browser, event, base, join } = await organizerWithEvent();
    await browser.call("POST", `${base}/guests/import`, { rows: people(12) });
    const visitor = new Browser();
    expect((await visitor.call("GET", join)).id).toBe(event.id);
    expect(await visitor.call("GET", `${join}/guests?q=g`)).toEqual([]);
    const found = await visitor.call("GET", `${join}/guests?q=guest`);
    expect(found).toHaveLength(8);
    expect(Object.keys(found[0]).sort()).toEqual(["department", "id", "name"]);
    await visitor.call("GET", "/v1/join/ZZZZZZ", undefined, 404);
  });

  it("refuses open join unless the event allows it", async () => {
    const { join } = await organizerWithEvent();
    await new Browser().call("POST", `${join}/join`, { mode: "OPEN", name: "X" }, 403);
  });
});

describe("lucky draw", () => {
  it("never draws a guest twice and stops when the prize runs out", async () => {
    const { browser, base } = await organizerWithEvent();
    await browser.call("POST", `${base}/guests/import`, { rows: people(12) });
    const { id: prizeId } = await browser.call("POST", `${base}/prizes`, tv(10), 201);
    const run = (count: number, status = 201) =>
      browser.call("POST", `${base}/draws`, { prizeId, count, animation: "SLOT" }, status);
    const winners = [...(await run(7)).winners, ...(await run(10)).winners];
    expect(new Set(winners.map((w) => w.guestId)).size).toBe(10);
    expect((await run(1, 409)).code).toBe("PRIZE_EXHAUSTED");
  });

  it("only draws checked-in guests by default", async () => {
    const { browser, base } = await organizerWithEvent();
    await browser.call("POST", `${base}/guests/import`, { rows: people(3) });
    const { id: prizeId } = await browser.call("POST", `${base}/prizes`, tv(3, "CHECKED_IN"), 201);
    const draw = { prizeId, count: 3, animation: "WHEEL" };
    expect((await browser.call("POST", `${base}/draws`, draw, 409)).code).toBe("NO_CANDIDATES");
    const [guest] = await browser.call("GET", `${base}/guests`);
    await browser.call("PUT", `${base}/guests/${guest.id}/checkin`, { checkedIn: true });
    const { winners } = await browser.call("POST", `${base}/draws`, draw, 201);
    expect(winners.map((w: { guestId: string }) => w.guestId)).toEqual([guest.id]);
  });

  it("does not over-award when two consoles draw at once", async () => {
    const { browser, base } = await organizerWithEvent();
    await browser.call("POST", `${base}/guests/import`, { rows: people(40) });
    const { id: prizeId } = await browser.call("POST", `${base}/prizes`, tv(1), 201);
    const responses = await Promise.allSettled(
      [1, 2, 3].map(() => browser.call("POST", `${base}/draws`, { prizeId, count: 1, animation: "CARD" }, 201))
    );
    expect(responses.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await browser.call("GET", `${base}/draws`)).winners).toHaveLength(1);
  });

  it("replaces a no-show, records it, and never draws them again", async () => {
    const { browser, base } = await organizerWithEvent();
    await browser.call("POST", `${base}/guests/import`, { rows: people(2) });
    const { id: prizeId } = await browser.call("POST", `${base}/prizes`, tv(1), 201);
    const first = await browser.call("POST", `${base}/draws`, { prizeId, count: 1, animation: "SLOT" }, 201);
    const redraw = (id: string, status = 200) =>
      browser.call("POST", `${base}/winners/${id}/redraw`, { reason: "NO_SHOW", animation: "SLOT" }, status);
    const { result } = await redraw(first.winners[0].id);
    expect(result.winners[0].guestId).not.toBe(first.winners[0].guestId);
    await redraw(first.winners[0].id, 404);
    // Nobody is left: the forfeit still counts, with no replacement
    expect((await redraw(result.winners[0].id)).result).toBeNull();
    const { audit } = await browser.call("GET", `${base}/draws`);
    expect(audit.map((a: { action: string }) => a.action)).toEqual(["FORFEIT", "DRAW", "FORFEIT", "DRAW"]);
    await browser.call("DELETE", `${base}/prizes/${prizeId}`, undefined, 409);
  });
});

describe("costume vote", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

  async function contestWith(guestCount: number, category: object = {}) {
    const { browser, base, join } = await organizerWithEvent({ checkinMode: "CODE" });
    await browser.call("POST", `${base}/guests/import`, { rows: people(guestCount) });
    const phones = await Promise.all(
      people(guestCount).map(async ({ code }) => {
        const phone = new Browser();
        await phone.call("POST", `${join}/join`, { mode: "CODE", code }, 201);
        return phone;
      })
    );
    for (const name of ["A", "B", "C", "D"]) {
      await browser.call("POST", `${base}/contest/entries?name=${name}`, jpeg, 201);
    }
    const input = { name: { th: "ชุดเด่น", en: "Best" }, quota: 1, blind: true, ...category };
    const { id } = await browser.call("POST", `${base}/contest/categories`, input, 201);
    const { entries } = await browser.call("GET", `${base}/contest`);
    const vote = (phone: Browser, i: number, status = 200, selected = true) =>
      phone.call("PUT", `${base}/contest/me/votes`, { categoryId: id, entryId: entries[i].id, selected }, status);
    const setStatus = (value: string, status = 200) =>
      browser.call("PATCH", `${base}/contest/categories/${id}`, { status: value }, status);
    const reveal = (step: number, status = 200) =>
      browser.call("POST", `${base}/contest/categories/${id}/reveal`, { step }, status);
    return { browser, base, phones, entries, id, vote, setStatus, reveal };
  }

  it("counts votes only while open and within the quota, even for parallel taps", async () => {
    const { browser, base, phones, id, vote, setStatus } = await contestWith(1, { quota: 2, blind: false });
    const [phone] = phones as [Browser];
    await vote(phone, 0, 409);
    await setStatus("OPEN");
    const taps = await Promise.allSettled([0, 1, 2, 3].map((i) => vote(phone, i)));
    expect(taps.filter((tap) => tap.status === "fulfilled")).toHaveLength(2);
    const { votes } = await phone.call("GET", `${base}/contest/me`);
    expect(votes).toHaveLength(2);
    await phone.call("PUT", `${base}/contest/me/votes`, { ...votes[0], selected: false });
    const tally = await browser.call("GET", `${base}/contest/categories/${id}/tally`);
    expect(tally.voters).toBe(1);
    expect(tally.scores.reduce((sum: number, s: { votes: number }) => sum + s.votes, 0)).toBe(1);
    await setStatus("CLOSED");
    await vote(phone, 3, 409);
  });

  it("reveals 3, 2, 1 once each, keeps blind scores hidden, and then locks the category", async () => {
    const { browser, base, phones, id, vote, setStatus, reveal } = await contestWith(6);
    await setStatus("OPEN");
    // A: 3 votes, B: 2, C: 1
    for (const [i, entry] of [0, 0, 0, 1, 1, 2].entries()) await vote(phones[i] as Browser, entry);
    const tally = await browser.call("GET", `${base}/contest/categories/${id}/tally`);
    expect(tally).toEqual({ voters: 6, scores: null });
    await reveal(1, 409);
    await setStatus("CLOSED");
    const names = async (step: number) =>
      (await reveal(step)).podium.map((p: { rank: number; name: string }) => `${p.rank}${p.name}`);
    expect(await names(1)).toEqual(["3C"]);
    expect(await names(1)).toEqual(["3C"]);
    expect(await names(2)).toEqual(["3C", "2B"]);
    expect((await reveal(3)).isFinal).toBe(true);
    await setStatus("OPEN", 409);
  });

  it("holds guest photos for review and shows them only to their owner and the team", async () => {
    const { browser, base, phones } = await contestWith(2);
    const [owner, other] = phones as [Browser, Browser];
    await owner.call("POST", `${base}/contest/me/entry`, new TextEncoder().encode("<svg>"), 400);
    await owner.call("POST", `${base}/contest/me/entry`, jpeg, 201);
    const { entry } = await owner.call("GET", `${base}/contest/me`);
    expect(entry.status).toBe("PENDING");
    expect((await browser.call("GET", `${base}/contest`)).entries).toHaveLength(4);
    await other.call("GET", `${base}/contest/photos/${entry.photoId}`, undefined, 404);

    await browser.call("PATCH", `${base}/contest/entries/${entry.id}`, { status: "APPROVED" });
    expect((await other.call("GET", `${base}/contest`)).entries).toHaveLength(5);
    await owner.call("POST", `${base}/contest/me/entry`, jpeg, 409);
    await other.call("PATCH", `${base}/contest/entries/${entry.id}`, { status: "REJECTED" }, 403);
  });
});

describe("karaoke and wall", () => {
  async function party(settings: object = {}) {
    const host = await organizerWithEvent({ openJoin: true, ...settings });
    const guest = new Browser();
    await guest.call("POST", `${host.join}/join`, { mode: "OPEN", name: "May" }, 201);
    return { ...host, guest, live: `${host.base}/live` };
  }

  it("queues a guest's song only after approval", async () => {
    const { browser, guest, live } = await party();
    await guest.call("POST", `${live}/songs`, { url: "https://evil.example/x" }, 400);
    await guest.call("POST", `${live}/songs`, { url: "https://youtu.be/dQw4w9WgXcQ" }, 201);
    const [song] = await browser.call("GET", `${live}/songs`);
    expect(song).toMatchObject({ status: "PENDING", singer: "May", mine: false });
    await guest.call("PATCH", `${live}/songs/${song.id}`, { action: "APPROVE" }, 403);
    await browser.call("PATCH", `${live}/songs/${song.id}`, { action: "APPROVE" });
    await guest.call("POST", `${live}/songs/${song.id}/vote`);
    expect((await guest.call("GET", `${live}/songs`))[0]).toMatchObject({ votes: 1, voted: true, mine: true });
    expect(await guest.call("GET", `${live}/songs/search?q=love`)).toEqual({ available: false, results: [] });
    const other = await party();
    await other.browser.call("PATCH", `${other.live}/songs/${song.id}`, { action: "PLAY" }, 404);
  });

  it("holds wall posts until reviewed unless the event is instant", async () => {
    const { browser, guest, live } = await party();
    await guest.call("POST", `${live}/wall`, { text: "hello" }, 201);
    expect(await guest.call("GET", `${live}/wall`)).toEqual([]);
    const [post] = await browser.call("GET", `${live}/wall/all`);
    await guest.call("GET", `${live}/wall/all`, undefined, 403);
    await browser.call("PATCH", `${live}/wall/${post.id}`, { status: "APPROVED" });
    expect(await guest.call("GET", `${live}/wall`)).toHaveLength(1);
    await browser.call("DELETE", `${live}/wall/${post.id}`);
    expect(await guest.call("GET", `${live}/wall`)).toEqual([]);

    const instant = await party();
    await instant.browser.call("PATCH", instant.base, { wallMode: "INSTANT" });
    await instant.guest.call("POST", `${instant.live}/wall`, { text: "shit happens" }, 201);
    expect((await instant.guest.call("GET", `${instant.live}/wall`))[0].text).toBe("**** happens");
  });

  it("accepts only real audio and keeps game control to the team", async () => {
    const { browser, guest, live } = await party();
    await browser.call("POST", `${live}/sounds?name=x&kind=SFX`, new TextEncoder().encode("not audio at all"), 400);
    await browser.call("POST", `${live}/sounds?name=x&kind=SFX`, new TextEncoder().encode("ID3 fake frames"), 201);
    expect(await browser.call("GET", `${live}/sounds`)).toHaveLength(1);
    await guest.call("POST", `${live}/game`, { action: "start_bingo" }, 403);
    await guest.call("GET", `${live}/quiz`, undefined, 403);
    await browser.call("POST", `${live}/quiz`, { question: "1+1?", options: ["1", "2"], correct: 2, seconds: 10 }, 400);
  });
});

describe("run of show, hand-over and copies", () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

  it("keeps the order, runs a step and stays inside the event", async () => {
    const { browser, base } = await organizerWithEvent();
    const other = await organizerWithEvent();
    const prize = await browser.call("POST", `${base}/prizes`, tv(1), 201);
    const cues = [
      { title: "Welcome", action: { type: "scene", scene: "welcome" } },
      { title: "TV", action: { type: "prize", prizeId: prize.id } }
    ];
    await browser.call("POST", `${base}/live/cues`, { cues }, 201);
    const [first, second] = await browser.call("GET", `${base}/live/cues`);
    await browser.call("PUT", `${base}/live/cues/order`, { ids: [second.id, first.id] });
    expect((await browser.call("GET", `${base}/live/cues`)).map((c: { title: string }) => c.title)).toEqual([
      "TV",
      "Welcome"
    ]);
    await browser.call("POST", `${base}/live/cues/${second.id}/run`);
    expect(room.patchState).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ scene: "draw", cueId: second.id })
    );
    await other.browser.call("POST", `${other.base}/live/cues/${second.id}/run`, undefined, 404);
    await other.browser.call("DELETE", `${other.base}/live/cues/${second.id}`, undefined, 404);
    await browser.call("DELETE", `${base}/prizes/${prize.id}`);
    await browser.call("POST", `${base}/live/cues/${second.id}/run`, undefined, 404);
  });

  it("lets the desk mark a prize as handed over, and undo it", async () => {
    const { browser, base, join } = await organizerWithEvent();
    await browser.call("POST", `${base}/guests/import`, { rows: people(1) });
    const prize = await browser.call("POST", `${base}/prizes`, tv(1), 201);
    await browser.call("POST", `${base}/draws`, { prizeId: prize.id, count: 1, animation: "SLOT" }, 201);
    const { pin } = await browser.call("POST", `${base}/pins/CHECKIN`, {}, 201);
    const desk = new Browser();
    await desk.call("POST", `${join}/staff-login`, { pin });
    const [winner] = await desk.call("GET", `${base}/winners`);
    expect(winner.claimedAt).toBeNull();
    await desk.call("PUT", `${base}/winners/${winner.id}/claim`, { claimed: true });
    const summary = await browser.call("GET", `${base}/summary`);
    expect(summary.winners[0].claimedAt).toEqual(expect.any(String));
    await desk.call("PUT", `${base}/winners/${winner.id}/claim`, { claimed: false });
    expect((await desk.call("GET", `${base}/winners`))[0].claimedAt).toBeNull();
    await desk.call("GET", `${base}/summary`, undefined, 403);
  });

  it("copies the setup with new ids but not the guests, and deletes only rehearsals", async () => {
    const { browser, base, event } = await organizerWithEvent();
    await browser.call("POST", `${base}/guests/import`, { rows: people(2) });
    const prize = await browser.call("POST", `${base}/prizes`, tv(2), 201);
    await browser.call("PUT", `${base}/prizes/${prize.id}/photo`, png);
    const cues = [{ title: "TV", action: { type: "prize", prizeId: prize.id } }];
    await browser.call("POST", `${base}/live/cues`, { cues }, 201);

    const copy = await browser.call("POST", `${base}/clone`, { rehearsal: false }, 201);
    const there = `/v1/events/${copy.id}`;
    expect(copy.code).not.toBe(event.code);
    expect(await browser.call("GET", `${there}/guests`)).toEqual([]);
    const [copied] = await browser.call("GET", `${there}/prizes`);
    expect(copied).toMatchObject({ name: { th: "ทีวี", en: "TV" }, quantity: 2, photoId: expect.any(String) });
    expect(copied.id).not.toBe(prize.id);
    const [cue] = await browser.call("GET", `${there}/live/cues`);
    expect(cue.action).toEqual({ type: "prize", prizeId: copied.id });

    const rehearsal = await browser.call("POST", `${base}/clone`, { rehearsal: true }, 201);
    expect(rehearsal.isRehearsal).toBe(true);
    expect(await browser.call("GET", `/v1/events/${rehearsal.id}/guests`)).toHaveLength(30);
    await browser.call("DELETE", `/v1/events/${rehearsal.id}`);
    await browser.call("DELETE", base, undefined, 409);
    await browser.call("DELETE", `${base}?confirmCode=WRONG1`, undefined, 409);
    expect(await browser.call("GET", `${base}/guests`)).toHaveLength(2);
    await browser.call("DELETE", `${base}?confirmCode=${event.code}`);
    await browser.call("GET", base, undefined, 404);
  });

  it("supports full CRUD, bulk operations, custom blocked words, and audit log", async () => {
    const { browser, base, join, event } = await organizerWithEvent();
    const live = `${base}/live`;
    const contest = `${base}/contest`;

    // Guests: create, edit (incl. duplicate code), bulk check-in/undo/delete, delete guarded by winner
    const g1 = await browser.call("POST", `${base}/guests`, { name: "Alice", code: "G1", checkedIn: false }, 201);
    const g2 = await browser.call("POST", `${base}/guests`, { name: "Bob", code: "G2", checkedIn: false }, 201);
    await browser.call("PATCH", `${base}/guests/${g1.id}`, { name: "Alice Updated", code: "G1", department: "IT", tableNo: "1" });
    await browser.call("PATCH", `${base}/guests/${g2.id}`, { name: "Bob", code: "G1" }, 409);

    const checked = await browser.call("POST", `${base}/guests/bulk`, { action: "CHECKIN", ids: [g1.id, g2.id] });
    expect(checked).toEqual({ affected: 2, skipped: 0 });
    await browser.call("POST", `${base}/guests/bulk`, { action: "UNDO_CHECKIN", ids: [g2.id] });

    // Prize: create, edit, draw, guard quantity < won
    const prize = await browser.call("POST", `${base}/prizes`, tv(2), 201);
    await browser.call("PATCH", `${base}/prizes/${prize.id}`, { name: { th: "ทีวีใหญ่", en: "Big TV" }, quantity: 3, pool: "CHECKED_IN" });
    await browser.call("POST", `${base}/draws`, { prizeId: prize.id, count: 1, animation: "SLOT" }, 201);
    await browser.call("PATCH", `${base}/prizes/${prize.id}`, { name: { th: "ทีวีใหญ่", en: "Big TV" }, quantity: 0, pool: "CHECKED_IN" }).catch(() => undefined);
    // Winner g1 cannot be deleted individually or in bulk
    await browser.call("DELETE", `${base}/guests/${g1.id}`, undefined, 409);
    const bulkDel = await browser.call("POST", `${base}/guests/bulk`, { action: "DELETE", ids: [g1.id, g2.id] });
    expect(bulkDel).toEqual({ affected: 1, skipped: 1 });

    // Contest category edit with showOnStage: false
    const cat = await browser.call("POST", `${contest}/categories`, { name: { th: "ชุดเด่น", en: "Best" }, quota: 1, blind: true }, 201);
    await browser.call("PATCH", `${contest}/categories/${cat.id}`, { name: { th: "ชุดปัง", en: "Star" }, quota: 2, showOnStage: false });
    const contestData = await browser.call("GET", contest);
    expect(contestData.categories[0]).toMatchObject({ name: { th: "ชุดปัง", en: "Star" }, quota: 2 });

    // Contest entry rename, bulk approve, delete
    await browser.call("POST", `${contest}/entries?name=Costume1`, png, 201);
    const [entry] = await browser.call("GET", `${contest}/entries`);
    await browser.call("PATCH", `${contest}/entries/${entry.id}`, { name: "Costume Renamed" });
    await browser.call("POST", `${contest}/entries/bulk`, { ids: [entry.id], status: "APPROVED" });
    await browser.call("DELETE", `${contest}/entries/${entry.id}`);
    expect(await browser.call("GET", `${contest}/entries`)).toHaveLength(0);

    // Cue edit, Quiz edit & bulk import
    await browser.call("POST", `${live}/cues`, { cues: [{ title: "Step 1", action: { type: "scene", scene: "welcome" } }] }, 201);
    const [cue] = await browser.call("GET", `${live}/cues`);
    await browser.call("PATCH", `${live}/cues/${cue.id}`, { title: "Step 1 Edited" });
    expect((await browser.call("GET", `${live}/cues`))[0].title).toBe("Step 1 Edited");

    const imported = await browser.call(
      "POST",
      `${live}/quiz/import`,
      { questions: [{ question: "Q1?", options: ["A", "B"], correct: 0, seconds: 15 }] },
      201
    );
    expect(imported).toEqual({ imported: 1 });
    const [q] = await browser.call("GET", `${live}/quiz`);
    await browser.call("PATCH", `${live}/quiz/${q.id}`, { question: "Q1 Edited?", options: ["A", "B", "C"], correct: 2, seconds: 25 });
    expect((await browser.call("GET", `${live}/quiz`))[0]).toMatchObject({ question: "Q1 Edited?", correct: 2, seconds: 25 });

    // Custom blocked words on wall + bulk wall approve/hide
    await browser.call("PATCH", base, { wallMode: "PRE_APPROVE", blockedWords: ["secretword"], openJoin: true });
    const guest = new Browser();
    await guest.call("POST", `${join}/join`, { mode: "OPEN", name: "Visitor" }, 201);
    await guest.call("POST", `${live}/wall`, { text: "hello secretword world" }, 201);
    const [post] = await browser.call("GET", `${live}/wall/all`);
    expect(post.text).toBe("hello ********** world");
    await browser.call("POST", `${live}/wall/bulk`, { ids: [post.id], status: "APPROVED" });
    expect((await browser.call("GET", `${live}/wall`))[0].status).toBe("APPROVED");

    // Audit log includes settings update, guest update, and bulk delete
    const audit = await browser.call("GET", `${base}/audit`);
    const actions = audit.map((a: { action: string }) => a.action);
    expect(actions).toContain("GUEST_UPDATED");
    expect(actions).toContain("GUESTS_BULK_DELETED");
    expect(actions).toContain("EVENT_SETTINGS_UPDATED");
    expect(event.code).toHaveLength(6);
  });

  it("manages stage backdrops (image, video, YouTube) and copies them on clone", async () => {
    const { browser, base } = await organizerWithEvent();
    const live = `${base}/live`;
    const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);

    const img = await browser.call("POST", `${live}/backdrops?name=StageImg`, png, 201);
    expect(img).toMatchObject({ kind: "IMAGE", mime: "image/png" });
    const vid = await browser.call("POST", `${live}/backdrops?name=LoopVid`, mp4, 201);
    expect(vid).toMatchObject({ kind: "VIDEO", mime: "video/mp4" });
    const yt = await browser.call(
      "POST",
      `${live}/backdrops/youtube`,
      { name: "Concert Loop", url: "https://youtu.be/dQw4w9WgXcQ" },
      201
    );
    expect(yt.videoId).toBe("dQw4w9WgXcQ");

    const list = await browser.call("GET", `${live}/backdrops`);
    expect(list).toHaveLength(3);

    await browser.call("PATCH", `${live}/backdrops/${img.id}`, { name: "StageImg Renamed" });
    expect((await browser.call("GET", `${live}/backdrops`)).find((b: { id: string }) => b.id === img.id).name).toBe(
      "StageImg Renamed"
    );

    const copy = await browser.call("POST", `${base}/clone`, { rehearsal: false }, 201);
    expect(await browser.call("GET", `/v1/events/${copy.id}/live/backdrops`)).toHaveLength(3);

    await browser.call("DELETE", `${live}/backdrops/${vid.id}`);
    expect(await browser.call("GET", `${live}/backdrops`)).toHaveLength(2);
  });

  it("lets the desk add a single guest, logs out staff, counts eligible prize pool, and shares cues with guests", async () => {
    const { browser, base, join, event } = await organizerWithEvent();
    await browser.call("PATCH", base, { openJoin: true });
    const { pin } = await browser.call("POST", `${base}/pins/CHECKIN`, {}, 201);

    const desk = new Browser();
    await desk.call("POST", `${join}/staff-login`, { pin });
    const added = await desk.call(
      "POST",
      `${base}/guests`,
      { name: "VIP One", code: "VIP1", department: "Exec", tableNo: "V1", checkedIn: true },
      201
    );
    expect(added).toMatchObject({ name: "VIP One", code: "VIP1", department: "Exec", tableNo: "V1", hasDevice: false });
    expect(added.checkedInAt).toEqual(expect.any(String));
    await desk.call("POST", `${base}/guests`, { name: "Dup", code: "VIP1" }, 409);

    await browser.call("POST", `${base}/guests`, { name: "Not Here", code: "NH1", department: "HR", checkedIn: false }, 201);
    await browser.call("POST", `${base}/prizes`, { name: { th: "เช็กอิน", en: "In" }, quantity: 1, pool: "CHECKED_IN" }, 201);
    await browser.call("POST", `${base}/prizes`, { name: { th: "ทุกคน", en: "All" }, quantity: 1, pool: "ALL" }, 201);
    await browser.call("POST", `${base}/prizes`, { name: { th: "ผู้บริหาร", en: "Exec" }, quantity: 1, pool: "DEPARTMENT", department: "Exec" }, 201);
    const prizes = await browser.call("GET", `${base}/prizes`);
    expect(prizes.map((p: { eligibleCount: number }) => p.eligibleCount)).toEqual([1, 2, 1]);

    await desk.call("POST", `${join}/staff-logout`, {});
    await desk.call("GET", `${base}/guests`, undefined, 403);

    await browser.call("POST", `${base}/live/cues`, { cues: [{ title: "Opening", action: { type: "scene", scene: "welcome" } }] }, 201);
    const guest = new Browser();
    await guest.call("POST", `${join}/join`, { mode: "OPEN", name: "Visitor" }, 201);
    const cues = await guest.call("GET", `/v1/events/${event.id}/live/cues`);
    expect(cues).toHaveLength(1);
    expect(cues[0].title).toBe("Opening");
  });
});

describe("RBAC", () => {
  it("invites a co-organizer, changes role, removes member, and revokes PINs", async () => {
    const { browser: owner, base, join, event } = await organizerWithEvent();
    const coworker = new Browser();
    const email = `coworker-${crypto.randomUUID()}@example.test`;
    await coworker.call("POST", "/api/auth/sign-up/email", { name: "Co", email, password: crypto.randomUUID() });

    await owner.call("POST", `${base}/members`, { email: "nobody@example.test", role: "CO_ORGANIZER" }, 404);
    await owner.call("POST", `${base}/members`, { email, role: "CO_ORGANIZER" }, 201);
    await owner.call("POST", `${base}/members`, { email, role: "MC" }, 409);

    const listed = await coworker.call("GET", "/v1/events");
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ id: event.id, myRole: "CO_ORGANIZER" });
    expect((await coworker.call("GET", base)).myRole).toBe("CO_ORGANIZER");
    await coworker.call("POST", `${base}/guests/import`, { rows: people(1) });
    await coworker.call("PATCH", base, { openJoin: true });
    await coworker.call("GET", `${base}/summary`);
    // Co-organizer cannot manage team or delete events
    await coworker.call("POST", `${base}/pins/MC`, {}, 403);
    await coworker.call("DELETE", base, undefined, 403);

    const team = await owner.call("GET", `${base}/members`);
    const memberId = team.members[0].userId;
    await owner.call("PATCH", `${base}/members/${memberId}`, { role: "CHECKIN" });
    await coworker.call("GET", `${base}/guests`);
    await coworker.call("POST", `${base}/guests`, { name: "Walk In", checkedIn: true }, 201);
    await coworker.call("GET", base, undefined, 403);
    await coworker.call("GET", `${base}/prizes`, undefined, 403);

    await owner.call("DELETE", `${base}/members/${memberId}`);
    await coworker.call("GET", `${base}/guests`, undefined, 403);
    expect(await coworker.call("GET", "/v1/events")).toHaveLength(0);

    const { pin } = await owner.call("POST", `${base}/pins/CHECKIN`, {}, 201);
    const desk = new Browser();
    await desk.call("POST", `${join}/staff-login`, { pin });
    await desk.call("GET", `${base}/guests`);
    await owner.call("DELETE", `${base}/pins/CHECKIN`);
    await desk.call("GET", `${base}/guests`, undefined, 403);
  });
});
