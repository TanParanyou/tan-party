# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

- **Monorepo:** `pnpm` workspaces + Turborepo (`apps/web`, `apps/api`, `packages/contracts`, `packages/db`, `packages/config-typescript`)
- **Frontend (`apps/web`):** Next.js 15 (App Router), React 19, TypeScript (`strict: true`, zero `any`), Tailwind CSS v4, TanStack Query v5, React Hook Form + Zod, Pure SVG Icons (`lucide-react`), `qrcode` — deployed on Vercel Hobby (Free) with Same-Origin Proxy (`/api/auth/*`, `/api/v1/*`)
- **Backend & Real-time (`apps/api`):** Cloudflare Workers, Hono (Clean Architecture 4 Layers), TypeScript, Better Auth, **Cloudflare Durable Objects (WebSockets Hibernation API — 1 `EventRoomDO` per event room)**, **Cloudflare R2** (photos & custom audio, 10 GB free, \$0 egress)
- **Database (`packages/db`):** Cloudflare D1 (SQLite) + Drizzle ORM + Drizzle Kit migrations
- **Contracts (`packages/contracts`):** Pure TypeScript types, `LocalizedText` (`{ th, en }`), Zod schemas, WebSocket message protocol contracts

## Users & Roles

- **Multi-Event Organizer (`ADMIN`):** ผู้จัดงาน/HR/ทีมสื่อสารองค์กร ล็อกอินผ่าน Better Auth เพื่อสร้างและจัดการหลายอีเวนต์แยกกันด้วย Event Code/QR และเก็บประวัติย้อนหลังได้
- **Event Helpers (Scoped Staff Link / PIN — ไม่ต้องสมัครบัญชี):**
  - `MC`: สลับซีนหน้าจอใหญ่, กด Soundboard (Local/Stage), รัน Lucky Draw, เปิด/ปิดโหวตและ Mini-Games
  - `MODERATOR`: อนุมัติ/ซ่อน/ลบข้อความและรูปบน Live Wall, อนุมัติคำขอเพลงคาราโอเกะ, อนุมัติผู้เข้าประกวดชุดแต่งกาย
  - `CHECKIN`: เช็กอินผู้ร่วมงานหน้าซุ้ม และถ่าย/อัปโหลดรูปผู้เข้าประกวดชุดแต่งกาย
- **Event Guests (30–500+ คน):** ผู้ร่วมงานสแกน QR เข้าผ่านเบราว์เซอร์มือถือได้ทันทีโดยไม่ต้องติดตั้งแอป (ตั้งค่ารูปแบบการยืนยันตัวตนต่ออีเวนต์ได้: ค่าเริ่มต้นคือเลือกชื่อจากรายชื่อ CSV/Excel หรือกรอกรหัสพนักงาน/Ticket Code ผูกกับ Browser Device Token, พร้อมสวิตช์เปิดโหมด `Open Join` สำหรับงานที่ไม่มีรายชื่อล่วงหน้า)

## Product Purpose

**TAN PARTY** คือระบบสันทนาการและควบคุมเวทีสำหรับงานเลี้ยงบริษัทและอีเวนต์ขนาดกลาง–ใหญ่ (30–500+ คน) แบบ **All-in-One Real-time Event Suite** ที่แยกหน้าจอชัดเจน 3 ฝั่ง (**MC / Admin Console**, **Big Screen Projector Display**, **Guest Mobile QR View**) และเชื่อมต่อกันแบบเรียลไทม์ผ่าน Cloudflare Durable Objects ภายใต้งบประมาณโครงสร้างพื้นฐานแบบ Free Tier

## Core Modules & Flows

1. **Multi-Event Dashboard, Check-in & Stage Orchestration:**
   - สร้างและจัดการหลายอีเวนต์, ตั้งค่า Branding (โลโก้, ชื่อธีมงาน, Preset สี 4 แบบ), Event Code & QR, นำเข้ารายชื่อแขก (CSV/Excel), ออกลิงก์/รหัส PIN แยกสิทธิ์ให้ทีมงาน
   - **Hybrid Guest UX:** ปกติแขกสลับแท็บเล่นได้อิสระ (`Karaoke`, `Wall & Photo`, `Costume Vote`, `Info`) แต่เมื่อ MC เปิดกิจกรรมสดที่ต้องเล่นพร้อมกัน (`Shake Race`, `Live Quiz`, `Digital Bingo`, `Live Poll`) หน้าจอมือถือแขกจะเด้ง **Live Takeover** ขึ้นมาอัตโนมัติ
2. **Soundboard (กระดานเอฟเฟกต์เสียง):**
   - รองรับ 2 โหมดเสียง: `Local` (ดังที่เครื่อง MC โดยตรง) และ `Remote Stage Trigger` (กดจากมือถือ MC ให้ไปดังออกจอ Big Screen ที่ต่อลำโพงเวที)
   - คลังเสียงมาตรฐานในระบบ + อัปโหลดไฟล์ MP3/WAV เอง (เก็บบน R2), **Pre-cache** ในเบราว์เซอร์เพื่อเล่นทันทีแบบไม่ดีเลย์แม้เน็ตงานช้า, ปุ่ม `STOP ALL`, คีย์ลัด (Hotkeys), ควบคุมระดับเสียง และ BGM Ducking
3. **Karaoke Queue (ระบบขอเพลงคาราโอเกะ):**
   - **Hybrid YouTube Search + Paste Link:** ค้นหาเพลงผ่าน YouTube Data API v3 พร้อมแคชผลค้นหาลง D1 เพื่อประหยัดโควตา 10,000 units/วัน + วางลิงก์ YouTube ฟรีไม่จำกัดผ่าน oEmbed (และสลับไปโหมดค้นหาบน YouTube แล้ววางลิงก์อัตโนมัติเมื่อโควตาใกล้เต็ม)
   - **Big Screen Auto-Player:** กรองคลิปที่ `videoEmbeddable=true` + ปุ่ม Fallback เปิดแท็บแยก, แถบแสดง `Now Singing` และ `Up Next`, ระบุชื่อผู้ร้อง/โต๊ะ/โหมดหาคู่ Duet, MC อนุมัติ/สลับคิว/ข้ามเพลง และแขกกด Upvote ดันเพลงได้
4. **Lucky Draw (ระบบสุ่มจับของรางวัล):**
   - ตั้งค่ารางวัลหลายระดับ, เลือกกลุ่มผู้มีสิทธิ์ต่อรางวัล (`Checked-in เท่านั้น` / `รายชื่อทั้งหมด` / `แยกตามแผนก`)
   - รองรับทั้งจับเดี่ยวและจับทีละหลายคน (`Batch 5–10 คน`), กันชื่อซ้ำ, ปุ่มสละสิทธิ์/ไม่อยู่หน้างานเพื่อสุ่มใหม่ทันทีพร้อม **Audit Log**
   - เลือกแอนิเมชันได้ 3 แบบ (`Wheel`, `Slot Ticker`, `Card Flip`) ซิงค์เสียงกลองรัว + Fanfare + Confetti อัตโนมัติ
5. **Costume / Best Dressed Vote (ระบบโหวตการแต่งกาย):**
   - รองรับทั้ง **ทีมงาน/ตากล้องอัปโหลดให้** และ **แขกส่งรูปสมัครเอง (มีคิวอนุมัติโดย Moderator)**
   - ตั้งค่าได้หลายหมวดรางวัล, กำหนดโควตาโหวตต่อคน/ต่อหมวด, สลับโหมด `Live Score` กับ `Blind Mode` (ซ่อนคะแนน) และมีหน้าจอ **Reveal ประกาศผล 3 → 2 → 1** บนจอใหญ่
6. **Live Reaction, Message Wall & Photo Wall:**
   - **Emoji Reactions** ลอยขึ้นจอใหญ่ได้ทันทีเป็น Overlay บนทุกซีน
   - ข้อความและรูปภาพตั้งค่าต่ออีเวนต์ได้ระหว่าง `Pre-approve` (อนุมัติก่อนขึ้นจอ) กับ `Instant + กรองคำหยาบ` พร้อมปุ่ม `Panic / Hide / Delete` ด่วนสำหรับ Moderator
7. **4 Mini-Games (Auto Live Takeover บนมือถือแขก):**
   - **Shake / Tap Race:** เขย่ามือถือ (`DeviceMotionEvent` พร้อมปุ่มแตะรัวสำรอง) แข่งเดี่ยวหรือแข่งทีมตามโต๊ะ/แผนก ใช้ **250ms client batching** เพื่อประหยัดโควตา Durable Objects
   - **Live Quiz:** ตอบคำถามไวสไตล์ Kahoot คิดคะแนนจากความถูกต้อง + ความเร็ว พร้อม Leaderboard สดขึ้นจอใหญ่
   - **Digital Bingo:** แจกการ์ด 5×5 สุ่มไม่ซ้ำให้แขกแต่ละคนบนมือถือ, MC กดจับเลขขึ้นจอใหญ่, ตรวจคำร้อง `BINGO!` อัตโนมัติฝั่ง Server
   - **Live Poll:** MC ยิงคำถามสำรวจความเห็นด่วน แสดงผลเป็นกราฟแท่ง Real-time บนจอใหญ่

## 3-Sprint Execution Roadmap

| Sprint | เป้าหมาย | ขอบเขตงานหลัก |
| :--- | :--- | :--- |
| **Sprint 1 (Core Party Ready)** | ขึ้นงานจริงได้เร็วที่สุด | Monorepo scaffold, D1/R2/`EventRoomDO` WebSockets, Multi-Event + Staff PIN, Check-in (CSV + Device Token), Big Screen Shell, Soundboard (`Local`/`Stage` + Pre-cache), Lucky Draw (3 animations + Audit Log), Costume Vote |
| **Sprint 2 (Music & Live Stage)** | เติมสีสันเวทีและเพลง | Karaoke Queue (Hybrid YouTube Cache + oEmbed + Auto-Player), Live Reaction Overlay, Message Wall & Live Photo Wall (R2 upload + Moderation) |
| **Sprint 3 (Mini-Games & Polish)** | ปลุกพลังทั้งฮอลล์ | Shake/Tap Race, Live Quiz, Digital Bingo, Live Poll, Theme Presets ครบ 4 แบบ, PWA Offline Cache, Load Test 500 concurrent |

## Free-Tier Capacity & Guardrails

| บริการ | โควตา Free Tier | แนวทางออกแบบให้ไม่เกินโควตา |
| :--- | :--- | :--- |
| **Cloudflare Durable Objects** (WebSockets + SQLite) | 100,000 req/วัน, 13,000 GB-s/วัน (WebSocket ขาเข้าคิด 20:1 = 2M ข้อความ/วัน, ขาออกฟรี) | ใช้ **WebSocket Hibernation API** + Client batching 250ms สำหรับ Shake Race + เก็บสถานะความถี่สูงใน DO |
| **Cloudflare D1** | 5 GB, อ่าน 5M แถว/วัน, เขียน 100k แถว/วัน | ไม่เขียนลง D1 ทุกครั้งที่เขย่าหรือกดอิโมจิ — ให้ DO จัดการแล้ว batch-flush เฉพาะผลสรุป/ประวัติสำคัญ |
| **Cloudflare R2** | 10 GB/เดือน, อ่าน 10M ครั้ง/เดือน, **Egress \$0 ฟรี** | บีบอัดรูปฝั่ง Client ก่อนอัปโหลด, จำกัดขนาดไฟล์เสียง/รูป, แยก path `events/{eventId}/...` |
| **Vercel Hobby** (`apps/web`) | ฟรี (Commercial limitations ตามเงื่อนไขแพลน) | Deploy Next.js + Same-Origin Proxy |
| **YouTube Data API v3 + oEmbed** | Search API 10,000 units/วัน + oEmbed ฟรีไม่จำกัด | แคชผลค้นหาลง D1 + fallback สลับเป็นวางลิงก์ oEmbed อัตโนมัติ |

## Accessibility & Inclusion

- Touch target ขั้นต่ำ `44×44px` บนมือถือแขก และปุ่ม Soundboard `64×64px+` สำหรับกดไวหน้างาน
- Contrast ข้อความหลักบน Dark Stage ≥ `4.5:1` เพื่อให้มองชัดจากระยะ 15–20 เมตรบนโปรเจกเตอร์
- ใช้ Pure SVG icons เท่านั้นสำหรับ UI Chrome (Emoji ใช้เฉพาะเป็นเนื้อหา Reaction ของแขกบนเวที)
- รองรับ Keyboard focus, `aria-label`, `prefers-reduced-motion`, และ i18n 2 ภาษา (`th` / `en`) ครบทุกหน้าจอ
