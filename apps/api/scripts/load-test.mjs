/**
 * Puts GUESTS phones into one room on a throwaway local Worker and times what the party does most.
 * This exercises the code, not Cloudflare's network or quotas.
 *
 *   pnpm --filter @tan-party/api load-test          (GUESTS=500 by default)
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unstable_startWorker } from "wrangler";

const GUESTS = Number(process.env.GUESTS ?? 500);
const BATCH = 25;
const cwd = fileURLToPath(new URL("..", import.meta.url));
const persist = fs.mkdtempSync(path.join(os.tmpdir(), "tan-party-load-"));
const origin = "http://localhost:3100";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

execFileSync(path.join(cwd, "node_modules/.bin/wrangler"), ["d1", "migrations", "apply", "tan-party-db", "--local", "--persist-to", persist], { cwd, stdio: "ignore" });
const worker = await unstable_startWorker({
  config: path.join(cwd, "wrangler.jsonc"),
  bindings: { BETTER_AUTH_SECRET: { type: "plain_text", value: "load-secret-load-secret-load-secret" } },
  dev: { persist, server: { port: 0 }, inspector: false, logLevel: "error" }
});
const base = (await worker.url).origin;

function client() {
  let cookie = "";
  return async (method, route, body) => {
    const response = await fetch(base + route, {
      method,
      headers: { "content-type": "application/json", origin, cookie },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const set = response.headers.getSetCookie().map((value) => value.split(";")[0]);
    cookie = [cookie, ...set].filter(Boolean).join("; ");
    const json = await response.json();
    if (!response.ok) throw new Error(`${method} ${route} ${response.status} ${json.code}`);
    return json;
  };
}

async function inBatches(count, make) {
  const results = [];
  for (let i = 0; i < count; i += BATCH) {
    results.push(...(await Promise.all(Array.from({ length: Math.min(BATCH, count - i) }, (_, j) => make(i + j)))));
  }
  return results;
}

async function connect(call, eventId, view) {
  const { ticket } = await call("POST", `/v1/events/${eventId}/ws-ticket/${view}`);
  const socket = new WebSocket(`${base.replace("http", "ws")}/v1/events/${eventId}/ws?ticket=${ticket}`);
  const phone = { socket, state: null, player: null };
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(String(data));
    if (message.state) phone.state = message.state;
    if (message.type === "player") phone.player = message.player;
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve);
    socket.addEventListener("error", () => reject(new Error("socket failed")));
  });
  return phone;
}

async function until(label, check, timeout = 30_000) {
  const started = performance.now();
  while (!check()) {
    if (performance.now() - started > timeout) throw new Error(`timed out: ${label}`);
    await sleep(20);
  }
  console.log(`${label}: ${Math.round(performance.now() - started)} ms`);
}

let failed = false;
try {
  const host = client();
  await host("POST", "/api/auth/sign-up/email", { name: "Load", email: "load@example.test", password: crypto.randomUUID() });
  const event = await host("POST", "/v1/events", { name: { th: "โหลด", en: "Load" }, openJoin: true });
  const live = `/v1/events/${event.id}/live`;
  const stage = await connect(host, event.id, "stage");
  const mc = await connect(host, event.id, "console");

  let started = performance.now();
  const phones = await inBatches(GUESTS, async (i) => {
    const call = client();
    await call("POST", `/v1/join/${event.code}/join`, { mode: "OPEN", name: `Guest ${i}` });
    return connect(call, event.id, "guest");
  });
  console.log(`${GUESTS} phones joined and connected: ${Math.round(performance.now() - started)} ms`);

  const all = (check) => () => phones.every(check);
  const send = (message) => phones.forEach((phone) => phone.socket.send(JSON.stringify(message)));

  mc.socket.send(JSON.stringify({ type: "scene_change", scene: "wall" }));
  await until("scene change reaches every phone", all((p) => p.state?.scene === "wall"));

  const question = await host("POST", `${live}/quiz`, { question: "1+1?", options: ["1", "2"], correct: 1, seconds: 60 });
  await host("POST", `${live}/game`, { action: "start_quiz", questionId: question.id });
  await until("question reaches every phone", all((p) => p.state?.game?.kind === "quiz"));
  await sleep(3200); // 3-2-1
  send({ type: "answer", gameId: phones[0].state.game.id, option: 1 });
  await until("every answer counted", () => stage.state?.game?.answered === GUESTS);
  await host("POST", `${live}/game`, { action: "close" });
  await until("every phone gets its score", all((p) => p.player?.correct === true));

  await host("POST", `${live}/game`, { action: "start_race", mode: "SOLO", seconds: 10 });
  await until("race reaches every phone", all((p) => p.state?.game?.kind === "race"));
  const raceId = phones[0].state.game.id;
  await sleep(3200);
  for (let i = 0; i < 20; i++) {
    send({ type: "shake_batch", gameId: raceId, count: 2 });
    await sleep(250);
  }
  await until("race result", () => stage.state?.game?.phase === "ended");
  const { players, leaders } = stage.state.game;
  console.log(`race: ${players} players, top score ${leaders[0]?.score} of 40 sent`);
  if (players !== GUESTS) throw new Error("some phones were not scored");

  phones.forEach((phone) => phone.socket.close());
  mc.socket.close();
  stage.socket.close();
} catch (error) {
  failed = true;
  console.error(error.message);
} finally {
  await worker.dispose();
  fs.rmSync(persist, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
