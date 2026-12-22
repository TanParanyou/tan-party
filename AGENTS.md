# tan-party Agent Guide

## Start here

> **Mandatory Pre-work & Development Rules (กฎเหล็กก่อนเริ่มงาน):**
> - **Read Before Editing:** อ่าน `AGENTS.md`, [`PRODUCT.md`](PRODUCT.md), และ [`DESIGN.md`](DESIGN.md) ก่อนเริ่มงานเสมอ
> - **Strict Scope & Minimal Blast Radius:** แก้เฉพาะไฟล์ที่เกี่ยวกับงานที่ได้รับมอบหมาย ห้าม refactor หรือจัดระเบียบโค้ดส่วนอื่นที่ไม่เกี่ยวข้อง
> - **Clarify Before Acting:** หากโจทย์กำกวมหรือมีทางเลือกทางสถาปัตยกรรมที่ยังไม่ตกลง ให้ถามผู้ใช้ก่อน ห้ามคาดเดา
> - **Verify & Report Evidence:** รันคำสั่งตรวจสอบจริง (`typecheck`, `lint`, `test`, i18n parity) และรายงานผลที่เห็นจริงก่อนสรุปว่างานเสร็จ
> - **Zero `any` Policy:** ห้ามใช้ `any`, `as any`, หรือ `@ts-ignore` เด็ดขาด ใช้ `unknown` + Zod schema validation (`"strict": true`, `"noUncheckedIndexedAccess": true`)
> - **Pure SVG Icons Only (Zero Emoji UI Icons):** ไอคอนบน UI Chrome ทั้งหมดต้องเป็น Pure SVG stroke icons (`lucide-react`) ห้ามใช้ Emoji แทนไอคอนระบบ (Emoji อนุญาตเฉพาะเนื้อหา Reaction Sticker ของแขกบนเวที) และห้ามใส่ `+ ` นำหน้าข้อความเมื่อปุ่มแสดงไอคอน Plus อยู่แล้ว
> - **No Hardcoded UI Strings (`th` / `en` Parity):** ข้อความ UI ทั้งหมดต้องดึงผ่านระบบ i18n (`messages/th.json` และ `messages/en.json`) ครบทั้งสองภาษา และข้อมูลธุรกิจใช้ `LocalizedText` (`{ th, en }`)
> - **Reuse First:** ตรวจ `packages/contracts`, `apps/web/src/components/ui/`, `apps/web/src/lib/`, และ `apps/api/src/application/` ก่อนสร้างของใหม่เสมอ
> - **Tailwind-first & Theme Tokens:** งาน UI ใน `apps/web` ใช้ Tailwind CSS v4 utilities และ Dark Stage semantic tokens ตาม [`DESIGN.md`](DESIGN.md)

---

## 1. Language & Communication

- **ตอบกลับผู้ใช้เป็นภาษาไทยเสมอ** กระชับ ตรงประเด็น และระบุไฟล์/บรรทัดที่แก้ไขชัดเจน
- ชื่อตัวแปร, ฟังก์ชัน, คลาส, Type, DTO และ Interface ใช้ **ภาษาอังกฤษ** ตามมาตรฐานสากล
- Comment ในโค้ดใช้ **ภาษาอังกฤษ** (อธิบาย "ทำไม" ไม่ใช่ "ทำอะไร")

---

## 2. Monorepo Map & Context Pointers

| Path | Purpose | Read When |
| :--- | :--- | :--- |
| [`PRODUCT.md`](PRODUCT.md) | ขอบเขตผลิตภัณฑ์, โมดูล, 3-Sprint roadmap, Free-Tier limits | วางแผนฟีเจอร์ใหม่หรือตรวจสอบ boundary |
| [`DESIGN.md`](DESIGN.md) | Dark Stage tokens, 4 Theme Presets, 3-View Layout specs | สร้างหรือแก้ UI, CSS, layout, component |
| [`mock-ui/index.html`](mock-ui/index.html) | Interactive 3-Screen Prototype (MC / Big Screen / Guest) | เทียบ layout, interactions, และ visual flow |
| `packages/contracts/` | Shared TypeScript types, Zod schemas, WS event protocol | เพิ่ม/แก้ DTO หรือ WebSocket event |
| `packages/db/` | Drizzle ORM schema & Cloudflare D1 migrations | แก้โครงสร้างตารางหรือ query |
| `apps/api/` | Cloudflare Workers + Hono + Durable Objects + R2 | แก้ Backend API, WebSocket, Storage |
| `apps/web/` | Next.js 15 + React 19 + Tailwind CSS v4 (PWA) | แก้หน้าจอ MC / Big Screen / Guest |

---

## 3. Clean Architecture & Edge Backend Guardrails (`apps/api`)

- **4 Layers:**
  - `domain/`: กติกาธุรกิจบริสุทธิ์ (Zero external dependencies)
  - `application/`: Ports & Use Cases (ขึ้นกับ `domain/` + `@tan-party/contracts` เท่านั้น)
  - `infrastructure/`: Drizzle D1, Better Auth, R2 `FileStoragePort`, YouTube API/oEmbed adapter, `EventRoomDO` Durable Object
  - `presentation/`: Hono routes, auth/PIN middleware, WebSocket upgrade handler, DI container
- **Edge Runtime Only:** ใช้ Web Standard APIs (`crypto.randomUUID()`, `fetch`, `Web Crypto`) เท่านั้น ห้ามใช้ Node built-ins (`fs`, `path`, native `crypto`)
- **Multi-Event Isolation & Auth:** ทุก query/mutation ต้องกรองด้วย `eventId` เสมอ และตรวจสิทธิ์ฝั่ง Server อย่างใดอย่างหนึ่ง:
  1. Better Auth Organizer session (สำหรับ Dashboard/จัดการอีเวนต์)
  2. Scoped Staff PIN token (`MC`, `MODERATOR`, `CHECKIN`)
  3. Guest Device Token (ผูกกับรายชื่อผู้ร่วมงานหรือ Open Join session)
- **Boundary Validation & RFC 9457 Errors:** Validate HTTP body, WebSocket messages, และ external API responses จาก `unknown` ด้วย Zod; ส่ง Error เป็น RFC 9457 Problem Details พร้อม `code`, `traceId` และข้อความตาม locale (`th`/`en`)
- **No Secret Logging:** ห้ามอ่าน แสดง หรือ log API keys, tokens, cookies, หรือ `.env`/`.dev.vars`

---

## 4. Realtime (`EventRoomDO`) & Storage (`R2`) Guardrails

- **WebSocket Hibernation API Mandatory:** `EventRoomDO` ต้องใช้ `ctx.acceptWebSocket`, `webSocketMessage`, และ `webSocketClose` (ห้ามถือ loop/timer ที่กัน hibernate โดยไม่จำเป็น) เพื่อรักษาโควตา Cloudflare Free Tier
- **Keep High-Frequency Events Out of D1:** ข้อความความถี่สูง (`shake_batch`, `reaction_burst`, `soundboard_trigger`, `scene_change`, `quiz_tick`) จัดการใน `EventRoomDO` memory/SQLite แล้ว batch-flush เฉพาะผลสรุป/Log สำคัญลง D1
- **Client Batching & Rate Limits:** `Shake / Tap Race` ต้อง batch ฝั่ง Client ทุก **`250ms`** ก่อนส่งผ่าน WebSocket; จำกัดอัตราการส่ง Emoji/Message ต่อ Device Token กันสแปม
- **R2 Upload Safety:** ตรวจสอบ MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `audio/mpeg`, `audio/wav`) และจำกัดขนาดไฟล์ฝั่ง Server เสมอ; จัดเก็บแยกตาม prefix `events/{eventId}/...`
- **YouTube Quota Protection:** แคชผลค้นหาจาก YouTube Data API v3 ลง D1 และสลับไปใช้โหมดวางลิงก์ (oEmbed ฟรี) อัตโนมัติเมื่อใกล้ชนโควตาหรือเกิด HTTP 403/429

---

## 5. Frontend & React Stability Standards (`apps/web`)

- **Central UI Primitives:** ใช้คอมโพเนนต์กลางจาก `apps/web/src/components/ui/` ห้ามใช้ฟอร์มดิบหรือปุ่มลอย ๆ
- **44×44px Touch Targets:** ทุก interactive control บนมือถือต้องมีพื้นที่แตะ ≥ `44×44px` และ Soundboard pads ≥ `64×64px`
- **Locked Header/Footer Modals & Drawers:** ใช้ ref-counted body scroll lock (ห้ามแก้ `document.body.style.overflow` ตรง ๆ) จัดโครง `flex flex-col overflow-hidden` (`max-h-[90vh]` หรือ `h-full`) โดย `shrink-0` ที่ header/footer และ `min-h-0 flex-1 overflow-y-auto` เฉพาะ body
- **React Stability:** ห้ามใส่ un-memoized hook object ใน `useEffect` deps (เก็บใน `useRef` แทน); ห้ามใส่ `{ value: "" }` ซ้ำใน `<Select>` wrapper ที่มี `placeholder`/`allOptionLabel`
- **Double Submit & Audit Safety:** ล็อก `isLoading` ระหว่างยิง API; ปุ่ม Re-draw ใน Lucky Draw และ Delete/Panic Hide ต้องบันทึก Audit Log หรือขอ Confirmation

---

## 6. Verification Gates & Git Hygiene

ก่อนรายงานว่างานเสร็จ ต้องรันคำสั่งตรวจสอบที่เกี่ยวข้องหลังการแก้ไขล่าสุด:

```bash
pnpm turbo run typecheck lint test
```

- ตรวจสอบ `th` / `en` key parity ใน `messages/`
- ตรวจสอบว่าไม่มี `any`, ไม่มี Emoji แทนไอคอน UI Chrome, และไม่มี `+ ` นำหน้าปุ่มที่มีไอคอน Plus
- ใช้ **Conventional Commits:** `type(scope): description` (`feat`, `fix`, `refactor`, `docs`, `style`, `chore`, `test`)
- **Do Not Commit:** `.env`, `.env.*`, `.dev.vars`, `.wrangler/`, `.next/`, `dist/`, `node_modules/`, secrets, หรือ tokens
