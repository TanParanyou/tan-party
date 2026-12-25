import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GET_READY_MS, serverMessageSchema, type ServerMessage } from "@tan-party/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";

/** Boots the real Worker, so this covers the ticket, the Durable Object and the WebSocket together. */
const cwd = fileURLToPath(new URL("..", import.meta.url).href);
const persist = fs.mkdtempSync(path.join(os.tmpdir(), "tan-party-"));
let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
let base: string;
let cookie = "";

async function call(method: string, route: string, body?: unknown) {
  const response = await fetch(base + route, {
    method,
    headers: { "content-type": "application/json", origin: "http://localhost:3100", cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const cookies = [...response.headers].filter(([name]) => name === "set-cookie");
  cookie = [cookie, ...cookies.map(([, value]) => value.split(";")[0])].filter(Boolean).join("; ");
  const json = JSON.parse(await response.text());
  expect(response.ok, `${route} ${JSON.stringify(json)}`).toBe(true);
  return json;
}

async function connect(eventId: string, view: string) {
  const { ticket } = await call("POST", `/v1/events/${eventId}/ws-ticket/${view}`);
  const socket = new WebSocket(`${base.replace("http", "ws")}/v1/events/${eventId}/ws?ticket=${ticket}`);
  const seen: ServerMessage[] = [];
  socket.addEventListener("message", ({ data }) => seen.push(serverMessageSchema.parse(JSON.parse(String(data)))));
  return {
    seen,
    send: (message: object) => socket.send(JSON.stringify(message)),
    close: () => socket.close(),
    waitFor: (match: (message: ServerMessage) => boolean) =>
      expect.poll(() => seen.some(match), { timeout: 12_000 }).toBe(true)
  };
}

beforeAll(async () => {
  execFileSync(
    path.join(cwd, "node_modules/.bin/wrangler"),
    ["d1", "migrations", "apply", "tan-party-db", "--local", "--persist-to", persist],
    { cwd, stdio: "ignore" }
  );
  worker = await unstable_startWorker({
    config: path.join(cwd, "wrangler.jsonc"),
    bindings: { BETTER_AUTH_SECRET: { type: "plain_text", value: "test-secret-test-secret-test-secret" } },
    dev: { persist, server: { port: 0 }, inspector: false, logLevel: "error" }
  });
  base = (await worker.url).origin;
}, 60_000);
afterAll(async () => {
  await worker?.dispose();
  fs.rmSync(persist, { recursive: true, force: true });
});

it("carries scenes, sounds and draws to the right screens", async () => {
  await call("POST", "/api/auth/sign-up/email", {
    name: "Org",
    email: "org@example.test",
    password: crypto.randomUUID()
  });
  const event = await call("POST", "/v1/events", { name: { th: "งาน", en: "Party" }, openJoin: true });
  await call("POST", `/v1/join/${event.code}/join`, { mode: "OPEN", name: "May" });

  let stage = await connect(event.id, "stage");
  const guest = await connect(event.id, "guest");
  const mc = await connect(event.id, "console");
  // The console gets what happened before it connected
  await mc.waitFor((m) => m.type === "log" && m.entries.some((e) => e.kind === "checkin" && e.text === "May"));
  await mc.waitFor((m) => m.type === "stats" && m.stats.stages === 1);
  await mc.waitFor((m) => m.type === "stats" && m.stats.online === 1 && m.stats.checkedIn === 1);

  mc.send({ type: "scene_change", scene: "draw" });
  await stage.waitFor((m) => m.type === "state" && m.state.scene === "draw");
  await guest.waitFor((m) => m.type === "state" && m.state.scene === "draw");
  await mc.waitFor((m) => m.type === "log" && m.entries.length === 1 && m.entries[0]?.text === "draw");
  expect([...stage.seen, ...guest.seen].some((m) => m.type === "log")).toBe(false);

  guest.send({ type: "scene_change", scene: "welcome" });
  await guest.waitFor((m) => m.type === "error" && m.code === "FORBIDDEN");

  mc.send({ type: "soundboard_trigger", sfxId: "fanfare", volume: 0.5 });
  await stage.waitFor((m) => m.type === "sfx" && m.sfxId === "fanfare");
  expect(guest.seen.some((m) => m.type === "sfx")).toBe(false);

  const prize = await call("POST", `/v1/events/${event.id}/prizes`, { name: { th: "ทีวี", en: "TV" }, quantity: 1 });
  await call("POST", `/v1/events/${event.id}/draws`, { prizeId: prize.id, count: 1, animation: "SLOT" });
  for (const screen of [stage, guest, mc]) {
    await screen.waitFor((m) => m.type === "draw" && m.state.draw?.winners[0]?.name === "May");
  }

  // A projector that reconnects gets the current picture back
  const again = await connect(event.id, "stage");
  await again.waitFor((m) => m.type === "state" && m.state.draw?.winners.length === 1);

  // The console learns that a big screen went away
  again.close();
  stage.close();
  await mc.waitFor((m) => m.type === "log" && m.entries.length === 1 && m.entries[0]?.kind === "stage_off");
  await mc.waitFor((m) => m.type === "stats" && m.stats.stages === 0);
  stage = await connect(event.id, "stage");

  // The online count follows guests who leave
  guest.close();
  await mc.waitFor((m) => m.type === "stats" && m.stats.online === 0);

  // Games: phones answer over the socket and only the team sees the running count
  mc.send({ type: "scene_change", scene: "game" });
  const player = await connect(event.id, "guest");
  const live = `/v1/events/${event.id}/live`;
  const question = await call("POST", `${live}/quiz`, { question: "1+1?", options: ["1", "2"], correct: 1, seconds: 30 });
  await call("POST", `${live}/game`, { action: "start_quiz", questionId: question.id });
  await player.waitFor((m) => m.type === "state" && m.state.game?.kind === "quiz");
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const quizId = player.seen.flatMap((m) => (m.type === "state" && m.state.game ? [m.state.game.id] : [])).at(-1);
  // Answers during 3-2-1 are ignored
  player.send({ type: "answer", gameId: quizId, option: 0 });
  await sleep(GET_READY_MS + 200);
  player.send({ type: "answer", gameId: quizId, option: 1 });
  await player.waitFor((m) => m.type === "player" && m.player.choice === 1);
  await call("POST", `${live}/game`, { action: "close" });
  await player.waitFor((m) => m.type === "player" && m.player.correct === true && m.player.score > 500);
  await stage.waitFor(
    (m) => m.type === "state" && m.state.game?.kind === "quiz" && m.state.game.leaders[0]?.name === "May"
  );

  await call("POST", `${live}/game`, { action: "start_race", mode: "SOLO", seconds: 5 });
  await player.waitFor((m) => m.type === "state" && m.state.game?.kind === "race");
  const raceId = player.seen.flatMap((m) => (m.type === "state" && m.state.game ? [m.state.game.id] : [])).at(-1);
  await sleep(GET_READY_MS + 200);
  player.send({ type: "shake_batch", gameId: raceId, count: 7 });
  await player.waitFor((m) => m.type === "points" && m.points.score > 50);
  // A phone that drops out keeps its score when it comes back
  await sleep(300);
  player.close();
  const back = await connect(event.id, "guest");
  await back.waitFor((m) => m.type === "player" && m.player.gameId === raceId && m.player.score === 7);
  back.send({ type: "shake_batch", gameId: raceId, count: 3 });
  // The room ends the race by itself
  await stage.waitFor(
    (m) => m.type === "state" && m.state.game?.kind === "race" && m.state.game.phase === "ended" && m.state.game.leaders[0]?.score === 10
  );

  // Party points add up across games
  mc.send({ type: "scene_change", scene: "scores" });
  await stage.waitFor(
    (m) => m.type === "state" && m.state.scene === "scores" && (m.state.scores?.people[0]?.score ?? 0) > 150
  );

  back.send({ type: "reaction", emoji: "🎉" });
  await stage.waitFor((m) => m.type === "reaction");
  await call("POST", `${live}/game`, { action: "end" });
  await stage.waitFor((m) => m.type === "state" && m.state.scene === "scores" && m.state.game === null);

  const forged = await fetch(`${base}/v1/events/${event.id}/ws?ticket=x.y`, { headers: { upgrade: "websocket" } }).catch(() => null);
  expect(forged?.status ?? 401).toBe(401);
}, 45_000);

it("rehearses with simulated guests who play by themselves, and cleans up after", async () => {
  const [real] = await call("GET", "/v1/events");
  const event = await call("POST", `/v1/events/${real.id}/clone`, { rehearsal: true });
  const stage = await connect(event.id, "stage");
  await call("POST", `/v1/events/${event.id}/live/game`, { action: "start_race", mode: "TABLE", seconds: 5 });
  await stage.waitFor(
    (m) =>
      m.type === "state" && m.state.game?.kind === "race" && m.state.game.phase === "ended" &&
      m.state.game.players === 30 && m.state.game.leaders.length === 5
  );
  expect((await call("GET", `/v1/events/${event.id}/summary`)).scores).toHaveLength(30);
  await call("DELETE", `/v1/events/${event.id}`);
  expect((await call("GET", "/v1/events")).map((e: { id: string }) => e.id)).toEqual([real.id]);
}, 45_000);
