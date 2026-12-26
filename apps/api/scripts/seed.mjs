/**
 * Seeds realistic, ready-to-use local data for TAN PARTY (accounts, 2 events,
 * guests, prizes, draw history, costume contest, quiz, sounds, stage backdrops,
 * YouTube loops, cues, wall posts, and best-effort karaoke songs).
 *
 *   pnpm db:seed              (idempotent: skips if already seeded)
 *   pnpm db:seed -- --reset   (deletes existing seeded events and recreates them)
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { unstable_startWorker } from "wrangler";

const cwd = fileURLToPath(new URL("..", import.meta.url));
const reset = process.argv.includes("--reset");
const ORIGIN = process.env.SEED_ORIGIN ?? "http://localhost:3100";
const DEFAULT_API = process.env.SEED_API_URL ?? "http://127.0.0.1:8790";

const ADMIN = { name: "แทน (ผู้จัดงาน)", email: "admin@tanparty.local", password: "party1234" };
const CO_ORG = { name: "แพรว (ผู้ร่วมจัดงาน)", email: "co@tanparty.local", password: "party1234" };
const SEEDED_NAMES = ["งานเลี้ยงประจำปี TAN 2026", "เอาท์ติ้งประจำปี TAN 2027"];

/* ---------- Pure binary generators (no external deps) ---------- */

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = (CRC_TABLE[(c ^ buf[i]) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crc]);
}

function makePng(width, height, pixelFn) {
  const raw = Buffer.alloc(height * (1 + width * 3));
  let offset = 0;
  for (let y = 0; y < height; y++) {
    raw[offset++] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x / width, y / height, x, y);
      raw[offset++] = Math.max(0, Math.min(255, Math.round(r)));
      raw[offset++] = Math.max(0, Math.min(255, Math.round(g)));
      raw[offset++] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      pngChunk("IHDR", ihdr),
      pngChunk("IDAT", deflateSync(raw, { level: 6 })),
      pngChunk("IEND", Buffer.alloc(0))
    ])
  );
}

const lerp = (a, b, t) => a + (b - a) * t;
const gradientPng = (width, height, c1, c2, glow) =>
  makePng(width, height, (u, v) => {
    const t = Math.min(1, Math.max(0, u * 0.65 + v * 0.35));
    let r = lerp(c1[0], c2[0], t);
    let g = lerp(c1[1], c2[1], t);
    let b = lerp(c1[2], c2[2], t);
    if (glow) {
      const dx = u - glow.cx;
      const dy = v - glow.cy;
      const d = Math.exp(-(dx * dx + dy * dy) / glow.spread);
      r = lerp(r, glow.color[0], d * glow.alpha);
      g = lerp(g, glow.color[1], d * glow.alpha);
      b = lerp(b, glow.color[2], d * glow.alpha);
    }
    return [r, g, b];
  });

function makeWav(notesHz, durationSec = 1.2) {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 20) * Math.exp(-t * 2.2);
    let sample = 0;
    for (const hz of notesHz) sample += Math.sin(2 * Math.PI * hz * t);
    const val = Math.round((sample / notesHz.length) * env * 14000);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, val)), 44 + i * 2);
  }
  return new Uint8Array(buf);
}

/* ---------- HTTP client helper ---------- */

function createClient(baseUrl) {
  const cookies = new Map();
  return async function call(method, route, body, options = {}) {
    const headers = { origin: ORIGIN };
    const cookieHeader = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookieHeader) headers.cookie = cookieHeader;
    let payload;
    if (body instanceof Uint8Array) {
      headers["content-type"] = options.contentType ?? "application/octet-stream";
      payload = body;
    } else if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${route}`, { method, headers, body: payload });
    for (const setCookie of res.headers.getSetCookie()) {
      const [pair] = setCookie.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
    }
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (!options.allowFail && !res.ok) {
      throw new Error(`${method} ${route} failed (${res.status}): ${text}`);
    }
    return { status: res.status, ok: res.ok, json };
  };
}

async function ensureAccount(baseUrl, account) {
  const call = createClient(baseUrl);
  const signUp = await call("POST", "/api/auth/sign-up/email", account, { allowFail: true });
  if (!signUp.ok) {
    const signIn = await call(
      "POST",
      "/api/auth/sign-in/email",
      { email: account.email, password: account.password },
      { allowFail: true }
    );
    if (!signIn.ok) {
      throw new Error(`Could not sign up or sign in ${account.email}: ${JSON.stringify(signIn.json)}`);
    }
  }
  return call;
}

function dayOffset(days = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ---------- Realistic Thai party seed data ---------- */

const GUESTS = [
  ["ก้องภพ ใจดี", "EMP001", "Engineering", "1"],
  ["เมย์ ธัญญารัตน์", "EMP002", "HR & People", "1"],
  ["ต้น นนทกร", "EMP003", "Engineering", "1"],
  ["แพรว พิมพ์ชนก", "EMP004", "Product & Design", "1"],
  ["ฟ้า อารียา", "EMP005", "Sales", "1"],
  ["บอส ภัทรพล", "EMP006", "Finance & Ops", "2"],
  ["พลอย ศิริพร", "EMP007", "Marketing", "2"],
  ["เจมส์ ปริญญา", "EMP008", "Engineering", "2"],
  ["มุก กัญญาณัฐ", "EMP009", "Product & Design", "2"],
  ["ข้าวฟ่าง ณัฐธิดา", "EMP010", "Sales", "2"],
  ["ไผ่ ธีรภัทร", "EMP011", "Engineering", "3"],
  ["จูน วรัญญา", "EMP012", "HR & People", "3"],
  ["เบนซ์ ศุภกร", "EMP013", "Marketing", "3"],
  ["ออม ชนิดา", "EMP014", "Finance & Ops", "3"],
  ["ภูมิ ภานุวัฒน์", "EMP015", "Sales", "3"],
  ["นนท์ รัชพล", "EMP016", "Engineering", "4"],
  ["ปลา กุลธิดา", "EMP017", "Product & Design", "4"],
  ["กันต์ ธนกฤต", "EMP018", "Sales", "4"],
  ["อิ๋ว พัชราภา", "EMP019", "Marketing", "4"],
  ["ธาม พงศกร", "EMP020", "Finance & Ops", "4"],
  ["ฝน สุกัญญา", "EMP021", "HR & People", "5"],
  ["ตั้ม จักรกฤษณ์", "EMP022", "Engineering", "5"],
  ["แนน ปิยะธิดา", "EMP023", "Product & Design", "5"],
  ["วิน วริศ", "EMP024", "Sales", "5"],
  ["มิ้นท์ ญาณิศา", "EMP025", "Marketing", "5"],
  ["เอ็ม เอกชัย", "EMP026", "Finance & Ops", "6"],
  ["น้ำหวาน รินรดา", "EMP027", "HR & People", "6"],
  ["โอ๊ต พีรพัฒน์", "EMP028", "Engineering", "6"],
  ["ใบเตย ศศิวิมล", "EMP029", "Sales", "6"],
  ["แทน ภูมิพัฒน์", "EMP030", "Product & Design", "6"]
].map(([name, code, department, tableNo]) => ({ name, code, department, tableNo }));

const QUIZ_QUESTIONS = [
  {
    question: "ปีนี้บริษัทเราจัดงานเลี้ยงในธีมอะไร?",
    options: ["Neon Party", "Royal Retro", "Cowboy Night", "Outer Space"],
    correct: 0,
    seconds: 15
  },
  {
    question: "กิจกรรมไหนที่แจกของรางวัลใหญ่ที่สุดคืนนี้?",
    options: ["Karaoke", "Lucky Draw", "Photo Wall", "Digital Bingo"],
    correct: 1,
    seconds: 15
  },
  {
    question: "คำขวัญหลักของทีมเราในปี 2026 คือข้อใด?",
    options: ["Fast & Fun", "Build Together", "Always On", "Zero Bug"],
    correct: 1,
    seconds: 20
  },
  {
    question: "ถ้าอยากส่งข้อความหรือรูปขึ้นจอใหญ่ต้องเข้าแท็บไหน?",
    options: ["ชุดประกวด", "เพลง", "Wall", "งาน"],
    correct: 2,
    seconds: 15
  },
  {
    question: "เวลาเล่น Shake Race ต้องทำอย่างไรเพื่อเก็บคะแนนให้เร็วที่สุด?",
    options: ["เขย่ามือถือหรือแตะรัว ๆ", "กดแชร์ลิงก์", "เปิดไฟฉาย", "ถ่ายรูปโต๊ะ"],
    correct: 0,
    seconds: 15
  },
  {
    question: "ปีหน้าบริษัทเราจะจัดเอาท์ติ้งที่ไหน?",
    options: ["หัวหิน", "เชียงใหม่", "ภูเก็ต", "ระยอง"],
    correct: 2,
    seconds: 20
  }
];

/* ---------- Worker lifecycle ---------- */

async function resolveTarget() {
  try {
    const res = await fetch(`${DEFAULT_API}/health`, { signal: AbortSignal.timeout(1200) });
    if (res.ok) return { baseUrl: DEFAULT_API, dispose: async () => undefined };
  } catch {
    // Local dev server is not running; start an embedded worker using the same persist dir.
  }
  const persist = path.join(cwd, ".wrangler/state");
  execFileSync(
    path.join(cwd, "node_modules/.bin/wrangler"),
    ["d1", "migrations", "apply", "tan-party-db", "--local", "--persist-to", persist],
    { cwd, stdio: "inherit", env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" } }
  );
  const worker = await unstable_startWorker({
    config: path.join(cwd, "wrangler.jsonc"),
    dev: { persist, server: { port: 0 }, inspector: false, logLevel: "error" }
  });
  const baseUrl = (await worker.url).origin;
  return { baseUrl, dispose: () => worker.dispose() };
}

/* ---------- Main seed routine ---------- */

async function main() {
  const { baseUrl, dispose } = await resolveTarget();
  try {
    console.log(`Seeding TAN PARTY via ${baseUrl} ...`);
    const admin = await ensureAccount(baseUrl, ADMIN);
    await ensureAccount(baseUrl, CO_ORG);

    const existingList = (await admin("GET", "/v1/events")).json ?? [];
    const existingSeeded = existingList.filter((e) => SEEDED_NAMES.includes(e.name?.th));

    if (existingSeeded.length > 0 && !reset) {
      console.log("\nพบข้อมูลตัวอย่างอยู่แล้ว (ใช้ -- --reset หากต้องการล้างและสร้างใหม่):");
      for (const e of existingSeeded) {
        console.log(`  - ${e.name.th} (รหัส ${e.code}) -> ${ORIGIN}/dashboard/${e.id}`);
      }
      return;
    }

    if (reset) {
      for (const e of existingSeeded) {
        const query = e.isRehearsal ? "" : `?confirmCode=${encodeURIComponent(e.code)}`;
        await admin("DELETE", `/v1/events/${e.id}${query}`);
      }
    }

    /* ----- Event 1: Main Live Party ----- */
    const { json: ev1 } = await admin("POST", "/v1/events", {
      name: { th: "งานเลี้ยงประจำปี TAN 2026", en: "TAN Annual Party 2026" },
      theme: "neon",
      checkinMode: "NAME",
      openJoin: true,
      eventDate: dayOffset(0)
    });
    const base1 = `/v1/events/${ev1.id}`;
    const live1 = `${base1}/live`;
    const contest1 = `${base1}/contest`;

    await admin("PATCH", base1, {
      wallMode: "PRE_APPROVE",
      blockedWords: ["สปอยล์", "ขายของ", "spamlink"]
    });
    await admin("PUT", `${base1}/logo`, gradientPng(240, 80, [15, 23, 42], [56, 189, 248], {
      cx: 0.5,
      cy: 0.5,
      spread: 0.14,
      color: [255, 215, 49],
      alpha: 0.9
    }));
    await admin("POST", `${base1}/members`, { email: CO_ORG.email, role: "CO_ORGANIZER" });

    const pins = {};
    for (const role of ["MC", "MODERATOR", "CHECKIN"]) {
      pins[role] = (await admin("POST", `${base1}/pins/${role}`, {})).json.pin;
    }

    await admin("POST", `${base1}/guests/import`, { rows: GUESTS });
    const guestRows = (await admin("GET", `${base1}/guests`)).json;
    const byCode = new Map(guestRows.map((g) => [g.code, g]));

    // Check in 20 guests; leave EMP021-EMP024 to join via real client sessions; EMP025-EMP030 stay waiting.
    const bulkIds = GUESTS.slice(0, 20).map((g) => byCode.get(g.code).id);
    await admin("POST", `${base1}/guests/bulk`, { action: "CHECKIN", ids: bulkIds });

    const guestClients = [];
    for (const code of ["EMP021", "EMP022", "EMP023", "EMP024"]) {
      const gClient = createClient(baseUrl);
      await gClient("POST", `/v1/join/${ev1.code}/join`, { mode: "NAME", guestId: byCode.get(code).id });
      guestClients.push({ code, guest: byCode.get(code), call: gClient });
    }

    // Prizes
    const prizeDefs = [
      { name: { th: 'iPad Air 13" M3', en: 'iPad Air 13" M3' }, quantity: 1, pool: "CHECKED_IN", c1: [30, 58, 138], c2: [56, 189, 248] },
      { name: { th: "AirPods Pro", en: "AirPods Pro" }, quantity: 2, pool: "CHECKED_IN", c1: [17, 24, 39], c2: [85, 219, 156] },
      { name: { th: "Gift Voucher 2,000 บาท", en: "Gift Voucher 2,000 THB" }, quantity: 5, pool: "CHECKED_IN", c1: [120, 53, 15], c2: [255, 215, 49] },
      { name: { th: "รางวัลพิเศษทีม Engineering", en: "Engineering Special Prize" }, quantity: 2, pool: "DEPARTMENT", department: "Engineering" },
      { name: { th: "รางวัลพิเศษทุกคนในบริษัท", en: "All-Staff Special Prize" }, quantity: 3, pool: "ALL" }
    ];
    const prizeIds = [];
    for (const p of prizeDefs) {
      const { json: created } = await admin("POST", `${base1}/prizes`, {
        name: p.name,
        quantity: p.quantity,
        pool: p.pool,
        ...(p.department ? { department: p.department } : {})
      });
      prizeIds.push(created.id);
      if (p.c1 && p.c2) {
        await admin("PUT", `${base1}/prizes/${created.id}/photo`, gradientPng(320, 200, p.c1, p.c2));
      }
    }

    // Run 1 sample draw (2 winners) and mark the first as claimed.
    const { json: firstDraw } = await admin("POST", `${base1}/draws`, {
      prizeId: prizeIds[2],
      count: 2,
      animation: "SLOT"
    });
    if (firstDraw.winners[0]) {
      await admin("PUT", `${base1}/winners/${firstDraw.winners[0].id}/claim`, { claimed: true });
    }

    // Costume categories & entries
    const { json: catBest } = await admin("POST", `${contest1}/categories`, {
      name: { th: "ชุดแต่งกายยอดเยี่ยม", en: "Best Dressed" },
      quota: 2,
      blind: true
    });
    await admin("POST", `${contest1}/categories`, {
      name: { th: "ขวัญใจสายฮา", en: "Funniest Outfit" },
      quota: 1,
      blind: false
    });

    const staffCostumes = [
      { name: "แพรว · Neon Cyber", c1: [88, 28, 135], c2: [236, 72, 153] },
      { name: "ต้น · Retro Pop", c1: [15, 118, 110], c2: [253, 224, 71] },
      { name: "เมย์ · Disco Gold", c1: [113, 63, 18], c2: [250, 204, 21] },
      { name: "ก้อง · Space Traveler", c1: [15, 23, 42], c2: [77, 162, 255] }
    ];
    for (const c of staffCostumes) {
      await admin(
        "POST",
        `${contest1}/entries?name=${encodeURIComponent(c.name)}`,
        gradientPng(280, 360, c.c1, c.c2, { cx: 0.5, cy: 0.35, spread: 0.16, color: [255, 255, 255], alpha: 0.35 })
      );
    }
    // 2 pending guest-submitted costumes
    await guestClients[0].call(
      "POST",
      `${contest1}/me/entry`,
      gradientPng(280, 360, [6, 78, 59], [52, 211, 153])
    );
    await guestClients[1].call(
      "POST",
      `${contest1}/me/entry`,
      gradientPng(280, 360, [153, 27, 27], [251, 191, 36])
    );

    // Quiz questions
    await admin("POST", `${live1}/quiz/import`, { questions: QUIZ_QUESTIONS });
    const questions = (await admin("GET", `${live1}/quiz`)).json;

    // Sounds (WAV)
    await admin(
      "POST",
      `${live1}/sounds?${new URLSearchParams({ name: "Opening Chime", kind: "SFX" })}`,
      makeWav([523.25, 659.25, 783.99, 1046.5], 0.9),
      { contentType: "audio/wav" }
    );
    await admin(
      "POST",
      `${live1}/sounds?${new URLSearchParams({ name: "Party Groove BGM", kind: "BGM" })}`,
      makeWav([261.63, 329.63, 392.0, 493.88], 2.2),
      { contentType: "audio/wav" }
    );

    // Stage backdrops (3 uploaded 16:9 PNGs + 2 YouTube loops)
    const backdropArtworks = [
      {
        name: "Neon Horizon",
        data: gradientPng(640, 360, [15, 23, 42], [236, 72, 153], { cx: 0.5, cy: 0.45, spread: 0.12, color: [253, 224, 71], alpha: 0.85 })
      },
      {
        name: "Royal Gold Gala",
        data: gradientPng(640, 360, [12, 10, 9], [113, 63, 18], { cx: 0.35, cy: 0.4, spread: 0.18, color: [255, 215, 49], alpha: 0.55 })
      },
      {
        name: "Tropical Midnight",
        data: gradientPng(640, 360, [4, 47, 46], [3, 105, 161], { cx: 0.72, cy: 0.25, spread: 0.15, color: [85, 219, 156], alpha: 0.75 })
      }
    ];
    for (const bg of backdropArtworks) {
      await admin(
        "POST",
        `${live1}/backdrops?${new URLSearchParams({ name: bg.name })}`,
        bg.data,
        { contentType: "image/png" }
      );
    }
    await admin("POST", `${live1}/backdrops/youtube`, {
      name: "Lo-Fi Neon Stage",
      url: "https://www.youtube.com/watch?v=jfKfPfyJRdk"
    });
    await admin("POST", `${live1}/backdrops/youtube`, {
      name: "Concert Lights Loop",
      url: "https://www.youtube.com/watch?v=5qap5aO4i9A"
    });

    // Run of Show cues
    await admin("POST", `${live1}/cues`, {
      cues: [
        { title: "ต้อนรับและเช็กอิน QR", action: { type: "scene", scene: "welcome" } },
        { title: "เขย่ามือถือแข่ง (ทีมโต๊ะ)", action: { type: "game", command: { action: "start_race", mode: "TABLE", seconds: 20 } } },
        { title: "ควิซ: ธีมงานปีนี้", action: { type: "game", command: { action: "start_quiz", questionId: questions[0].id } } },
        { title: "ควิซ: รางวัลใหญ่คืนนี้", action: { type: "game", command: { action: "start_quiz", questionId: questions[1].id } } },
        { title: "โหวตชุดแต่งกายยอดเยี่ยม", action: { type: "vote", categoryId: catBest.id } },
        { title: "จับรางวัล: Gift Voucher", action: { type: "prize", prizeId: prizeIds[2] } },
        { title: "จับรางวัลใหญ่: iPad Air", action: { type: "prize", prizeId: prizeIds[0] } },
        { title: "สรุปแต้มสะสมทั้งงาน", action: { type: "scene", scene: "scores" } }
      ]
    });

    // Wall posts (4 approved incl. 2 photos, 3 pending incl. 1 photo)
    const wallSeeds = [
      { idx: 0, text: "โต๊ะ 5 พร้อมมากคืนนี้! สนุกสุด ๆ", photo: null, approve: true },
      { idx: 1, text: "บรรยากาศเวทีสวยมากกก Neon มาเต็ม", photo: gradientPng(400, 260, [30, 58, 138], [236, 72, 153]), approve: true },
      { idx: 2, text: "ขอให้ทุกคนโชคดีได้ iPad Air ครับ!", photo: null, approve: true },
      { idx: 3, text: "เช็กอินเรียบร้อย ทีม Design มารายงานตัว", photo: gradientPng(400, 260, [6, 78, 59], [85, 219, 156]), approve: true },
      { idx: 0, text: "ขอเพลงสนุก ๆ เปิดฟลอร์หน่อยครับ", photo: null, approve: false },
      { idx: 1, text: "ใครแต่งตัวปังสุดคืนนี้ เจอกันหน้าเวที!", photo: gradientPng(400, 260, [120, 53, 15], [250, 204, 21]), approve: false },
      { idx: 2, text: "รอเล่น Shake Race อยู่นะครับ", photo: null, approve: false }
    ];
    for (const w of wallSeeds) {
      const gc = guestClients[w.idx];
      if (w.photo) {
        await gc.call("POST", `${live1}/wall/photo?text=${encodeURIComponent(w.text)}`, w.photo, {
          contentType: "image/png"
        });
      } else {
        await gc.call("POST", `${live1}/wall`, { text: w.text });
      }
    }
    const wallAll = (await admin("GET", `${live1}/wall/all`)).json;
    const toApprove = wallAll.filter((p) => wallSeeds.some((s) => s.approve && s.text === p.text)).map((p) => p.id);
    if (toApprove.length > 0) {
      await admin("POST", `${live1}/wall/bulk`, { ids: toApprove, status: "APPROVED" });
    }

    // Best-effort karaoke songs (skip gracefully if offline / YouTube oEmbed blocked)
    await admin(
      "POST",
      `${live1}/songs`,
      { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", singer: "ก้อง (โต๊ะ 1)", duet: false },
      { allowFail: true }
    );
    await guestClients[0].call(
      "POST",
      `${live1}/songs`,
      { url: "https://www.youtube.com/watch?v=jfKfPfyJRdk", singer: "ฝน (โต๊ะ 5)", duet: true },
      { allowFail: true }
    );

    /* ----- Event 2: Upcoming Summer Outing ----- */
    const { json: ev2 } = await admin("POST", "/v1/events", {
      name: { th: "เอาท์ติ้งประจำปี TAN 2027", en: "TAN Summer Outing 2027" },
      theme: "tropical",
      checkinMode: "CODE",
      openJoin: false,
      eventDate: dayOffset(30)
    });
    const base2 = `/v1/events/${ev2.id}`;
    await admin("POST", `${base2}/guests/import`, {
      rows: GUESTS.slice(0, 10).map((g, i) => ({ ...g, code: `OUT${String(i + 1).padStart(3, "0")}` }))
    });
    await admin("POST", `${base2}/prizes`, { name: { th: "ที่พักริมทะเล 2 คืน", en: "Beach Resort 2 Nights" }, quantity: 2, pool: "ALL" });
    await admin("POST", `${base2}/prizes`, { name: { th: "กระเป๋าเดินทาง", en: "Luggage" }, quantity: 3, pool: "CHECKED_IN" });
    await admin("POST", `${base2}/contest/categories`, { name: { th: "ชุดชายหาดยอดเยี่ยม", en: "Best Beach Outfit" }, quota: 1, blind: true });
    await admin("POST", `${base2}/live/backdrops/youtube`, {
      name: "Tropical Sunset Loop",
      url: "https://www.youtube.com/watch?v=5qap5aO4i9A"
    });

    console.log("\n✅ Seed ข้อมูลเรียบร้อยแล้ว!");
    console.log("\nบัญชีผู้จัดงาน:");
    console.log(`  Owner:        ${ADMIN.email} / ${ADMIN.password}`);
    console.log(`  Co-organizer: ${CO_ORG.email} / ${CO_ORG.password}`);
    console.log(`\nงานหลัก: ${ev1.name.th} (รหัส: ${ev1.code})`);
    console.log(`  Dashboard:    ${ORIGIN}/dashboard/${ev1.id}`);
    console.log(`  MC Console:   ${ORIGIN}/mc/${ev1.id}`);
    console.log(`  Big Screen:   ${ORIGIN}/stage/${ev1.id}`);
    console.log(`  Guest Join:   ${ORIGIN}/e/${ev1.code}`);
    console.log(`  Staff Login:  ${ORIGIN}/staff/${ev1.code}`);
    console.log(`  Staff PINs:   MC=${pins.MC} | MODERATOR=${pins.MODERATOR} | CHECKIN=${pins.CHECKIN}`);
    console.log(`\nงานถัดไป: ${ev2.name.th} (รหัส: ${ev2.code})`);
    console.log(`  Dashboard:    ${ORIGIN}/dashboard/${ev2.id}`);
  } finally {
    await dispose();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
