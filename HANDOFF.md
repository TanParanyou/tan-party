# Handoff — TAN PARTY

> เอกสารส่งต่องานสำหรับโปรเจกต์ **`tan-party`** (`/Users/syaco/Documents/development/tan-party`) อัปเดตล่าสุด: 2026-12-21

---

## 1. สถานะปัจจุบัน (Current Status)

- **Done:** เสร็จสิ้นการออกแบบและสรุปสเปกครบทุกมิติ (`/grill-me`), สร้างชุดเอกสารตั้งต้น 3 ไฟล์ และสร้าง **Interactive 3-Screen Prototype (`mock-ui/index.html`)** พร้อมทดสอบเปิดพรีวิวแล้ว
- **Pending / Waiting for Sign-off:** รอตรวจสอบและอนุมัติ UX/UI บน [`mock-ui/index.html`](mock-ui/index.html) ก่อนเริ่มขึ้นโครง Monorepo และเขียนโค้ดจริง (ยังไม่ได้ `git init` หรือสร้าง `apps/` / `packages/`)
- **คำแนะนำ:** แนะนำเปิดโฟลเดอร์ `/Users/syaco/Documents/development/tan-party` เป็น Active Workspace ในรอบถัดไป

---

## 2. โฟลเดอร์โปรเจกต์และไฟล์ที่สร้างแล้ว

ตำแหน่งโปรเจกต์: `/Users/syaco/Documents/development/tan-party` (อ้างอิงโครงสร้างและมาตรฐานจาก `/Users/syaco/Documents/development/tan-home`)

| ไฟล์ | หน้าที่ / สาระสำคัญ |
| :--- | :--- |
| [`PRODUCT.md`](PRODUCT.md) | ขอบเขตผลิตภัณฑ์, บทบาทผู้ใช้, รายละเอียดครบทุกโมดูล, 3-Sprint Roadmap, และ Free-Tier Guardrails |
| [`DESIGN.md`](DESIGN.md) | Dark Stage Design System, 4 Theme Presets (`Neon`, `Gala`, `Tropical`, `Minimal`), Typography, และ Layout 3 หน้าจอ |
| [`AGENTS.md`](AGENTS.md) | กฎการพัฒนา, Clean Architecture 4 Layers, `EventRoomDO` (WebSocket Hibernation), R2 Safety, React Stability, Verification Gates |
| [`mock-ui/index.html`](mock-ui/index.html) | Interactive Prototype ไฟล์เดียวครบ 3 หน้าจอ (`MC Console` / `Big Screen 16:9` / `Guest Mobile`) ซิงค์สด + Web Audio Soundboard |

---

## 3. ข้อตกลงและสถาปัตยกรรมที่ล็อกไว้แล้ว (Locked Decisions)

- **กลุ่มเป้าหมาย & รูปแบบ:** งานเลี้ยงบริษัท/อีเวนต์ 30–500+ คน • Web App + PWA ไม่ต้องโหลดแอป • แยก 3 หน้าจอ (`MC/Admin`, `Big Screen`, `Guest Mobile`) • **Multi-Event Dashboard** แยกแต่ละงานด้วย Event Code/QR
- **บทบาท & การระบุตัวตน:**
  - Organizer ล็อกอินผ่าน Better Auth + แจก **Scoped Staff Link / PIN** ให้ทีมงานหน้างาน (`MC`, `MODERATOR`, `CHECKIN`)
  - Guest Check-in ตั้งค่าต่ออีเวนต์ได้: ค่าเริ่มต้นคือเลือกชื่อจาก CSV/Excel หรือกรอกรหัสพนักงาน/Ticket Code ผูก **Browser Device Token** (พร้อมสวิตช์เปิด `Open Join` ได้)
- **UX Sync Model:** **Hybrid** — แขกสลับแท็บเล่นอิสระ + เด้ง **Live Takeover** อัตโนมัติเมื่อ MC เปิดเกมสด (`Shake Race`, `Quiz`, `Bingo`, `Poll`)
- **โมดูลครบชุด:**
  1. **Soundboard:** `Local` + `Remote Stage Trigger` (ดังออก Big Screen), คลังเสียงมาตรฐาน + อัปโหลด MP3/WAV (R2), Browser Pre-cache, Hotkeys, `STOP ALL`, BGM Ducking
  2. **Karaoke Queue:** Hybrid YouTube Search (แคชลง D1 ประหยัดโควตา 10k/วัน) + วางลิงก์ YouTube ฟรีไม่จำกัดผ่าน oEmbed + Auto-Player บน Big Screen (`videoEmbeddable=true` + Fallback เปิดแท็บแยก), Duet, Upvote, MC Approval
  3. **Lucky Draw:** หลายระดับรางวัล, เลือก Pool ต่อรางวัล (Checked-in / ทั้งหมด / แผนก), Single & Batch 5–10 คน, กันซ้ำ, No-Show Re-draw + Audit Log, 3 แอนิเมชัน (`Slot` / `Wheel` / `Card Flip`) + กลองรัว & Confetti
  4. **Costume Vote:** Staff upload + Guest self-submit (มีคิวอนุมัติ), หลายหมวด, จำกัดโควตาโหวต, สลับ `Live Score` / `Blind Mode` + พิธีประกาศผล `3 → 2 → 1`
  5. **Live Wall & Photo Wall:** Emoji ลอยขึ้นจอทันที (Overlay ทุกซีน), ข้อความ/รูปสลับได้ระหว่าง `Pre-approve` กับ `Instant + กรองคำหยาบ` + ปุ่ม Panic/Hide ด่วน
  6. **4 Mini-Games:** `Shake / Tap Race` (เดี่ยว/ทีม), `Live Quiz` (Kahoot-style), `Digital Bingo` (ตรวจ BINGO ฝั่ง Server), `Live Poll`
- **Tech Stack (Free-Tier & เร็ว เหมือน `tan-home`):**
  - `pnpm` + `Turborepo` (`apps/web`, `apps/api`, `packages/contracts`, `packages/db`, `packages/config-typescript`)
  - **Frontend (`apps/web`):** Next.js 15, React 19, TypeScript strict (Zero `any`), Tailwind CSS v4, TanStack Query v5, React Hook Form + Zod, `lucide-react` (Pure SVG), `qrcode` → **Vercel Hobby (ฟรี)**
  - **Backend (`apps/api`):** Cloudflare Workers, Hono (Clean Architecture 4 Layers), Better Auth, Drizzle ORM + **Cloudflare D1**, **Cloudflare Durable Objects** (WebSockets Hibernation API — 1 `EventRoomDO`/งาน), **Cloudflare R2** (10 GB ฟรี, \$0 Egress)

---

## 4. บริการที่รันอยู่ & ผลตรวจสอบล่าสุด

- **Local Preview Server (background daemon):**
  - `python3 -m http.server 4173 --directory /Users/syaco/Documents/development/tan-party/mock-ui` → เข้าดูได้ที่ `http://localhost:4173`
- **ผลตรวจที่ผ่านแล้ว:**
  - `node --check` บน inline `<script>` ของ `mock-ui/index.html` ผ่าน (`JS_SYNTAX_OK`)
  - ไม่มี `+ ` นำหน้าปุ่มที่มีไอคอน `ICONS.plus`
  - ทดสอบเปิดจริงในเบราว์เซอร์ที่ `http://localhost:4173`: ไม่มี JS console errors, สลับธีม (`Neon` ↔ `Gala`) และสลับซีน (`Wall สด` → `สุ่มรางวัล` → `Live Quiz` + Guest Live Takeover) ทำงานครบ
  - *จุดสังเกตเล็กน้อยที่ความกว้าง `1280×800` โหมด 3 จอ:* แคปชันรูป Photo Wall และ Ticker คาราโอเกะตัดด้วย `...` และรายการล่างสุดของ Moderation queue เลยขอบล่าง 800px เล็กน้อย (แสดงเต็มเมื่อสลับไปโหมดจอเดียว)

---

## 5. ก้าวถัดไป (Next Steps)

1. **Review UX/UI:** ตรวจและปรับแก้ [`mock-ui/index.html`](mock-ui/index.html) / [`DESIGN.md`](DESIGN.md) หากต้องการปรับโทนสีหรือ Layout เพิ่ม
2. **Sprint 1 — Core Party Ready (ขึ้นโครงและออกงานได้จริง):**
   - `git init` + สร้างโครง Monorepo (`package.json`, `pnpm-workspace.yaml`, `turbo.json`, `eslint.config.mjs`, `packages/config-typescript`, `packages/contracts`, `packages/db`, `apps/api`, `apps/web`) ตามแบบ `/Users/syaco/Documents/development/tan-home`
   - ตั้งค่า Cloudflare D1 + R2 + `EventRoomDO` (WebSocket Hibernation) และ Better Auth + Staff PIN
   - พัฒนาโมดูล Sprint 1: Multi-Event Dashboard, Guest Check-in (CSV + Device Token), Big Screen Shell, Soundboard (`Local`/`Stage` + Pre-cache), Lucky Draw, และ Costume Vote
3. **Sprint 2 — Music & Live Stage:** Karaoke Queue (Hybrid YouTube Cache + oEmbed + Auto-Player) + Live Reaction/Message Wall & Live Photo Wall (R2 + Moderation)
4. **Sprint 3 — Mini-Games & Polish:** Shake/Tap Race, Live Quiz, Digital Bingo, Live Poll, Theme Presets ครบ 4 แบบ, PWA Offline Cache และ Load Test 500 concurrent

---

## 6. ข้อควรระวังสำคัญ (Guardrails สำหรับรอบถัดไป)

- **Cloudflare Free Tier:** `EventRoomDO` ต้องใช้ **WebSocket Hibernation API** + เก็บอีเวนต์ถี่ (`shake_batch` ทุก 250ms, `reaction_burst`, `soundboard_trigger`, `scene_change`) ใน DO memory/SQLite ห้ามเขียนลง D1 ทุกคลิก (flush เฉพาะผลสรุป/Log)
- **Cloudflare R2:** ฟรี 10 GB / Egress \$0 แต่บัญชี Cloudflare ต้องผูกบัตรเครดิตไว้ตอนเปิดใช้ R2; ทุกการอัปโหลดต้องตรวจ MIME allowlist + ขนาดไฟล์ + prefix `events/{eventId}/...`
- **YouTube Quota:** `search.list` ใช้ 100 units/ครั้ง → ต้องแคชผลลง D1 และมี fallback สลับไปวางลิงก์ผ่าน oEmbed ทันทีเมื่อใกล้ชนโควตา
- **Code Standards:** ห้ามใช้ `any`, ข้อความ UI ต้องครบ `th`/`en` parity, UI Chrome ใช้ Pure SVG เท่านั้น (Emoji ใช้เฉพาะเป็น Reaction Sticker ของแขก), และรัน `pnpm turbo run typecheck lint test` ก่อนจบงานทุกครั้ง
