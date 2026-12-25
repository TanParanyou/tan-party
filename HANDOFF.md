# Handoff — TAN PARTY

> เอกสารส่งต่องานสำหรับโปรเจกต์ **`tan-party`** (`/Users/syaco/Documents/development/tan-party`) อัปเดตล่าสุด: 2026-12-26

---

## 1. สถานะปัจจุบัน (Current Status)

- **Done:**
  - **Monorepo & Full-Stack Architecture:** `pnpm` + Turborepo (`apps/web`, `apps/api`, `packages/contracts`, `packages/db`, `packages/config-typescript`) พร้อม Clean Architecture 4 Layers และ strict TypeScript (Zero `any`)
  - **Sprint 1–3 Complete:** Multi-Event Dashboard, Better Auth + Scoped Staff PIN (`MC`, `MODERATOR`, `CHECKIN`), CSV/Excel Guest Import & Check-in + Device Token / Open Join, Big Screen 16:9 Stage (`EventRoomDO` WebSocket Hibernation), Soundboard (`Local`/`Stage`, Pre-cache, BGM Ducking, multi-layered procedural SFX ผ่าน master limiter), Lucky Draw (Single/Batch, 3 animations, No-Show Re-draw + Audit Log), Costume Vote (`Live Score`/`Blind Mode`, Reveal 3→2→1), Karaoke Queue (Hybrid YouTube Cache + oEmbed fallback + Auto-Player), Live Reaction/Message/Photo Wall (profanity filter + pre-approve/instant + Panic Hide), และ 4 Mini-Games (`Shake/Tap Race`, `Live Quiz`, `Digital Bingo`, `Live Poll`)
  - **Party Flow & Admin Redesign:** Run of Show cues, Party Points, Rehearsal Mode, Event Clone, Prize Hand-over Desk, Event Summary (CSV + photo album ZIP), และ Admin Console / Live Monitor โฉมใหม่ตามมาตรฐาน [`DESIGN.md`](DESIGN.md) (Light/Dark/System mode, responsive sidebar/bottom nav, `event_date` migration `0004_event_date.sql`)
  - **Ops & Quality Guardrails:** Ref-counted body scroll lock ใน `Dialog`, i18n `th`/`en` parity 100% (ไม่มี hardcoded UI string), CI workflow (`.github/workflows/ci.yml`), deploy scripts (`db:migrate:remote`, `deploy`), และคู่มือ [`README.md`](README.md)
- **Remaining (ต้องทำเมื่อพร้อมขึ้น Production จริง):**
  1. ผูก `git remote` และ push โค้ดขึ้น repository ปลายทาง
  2. สร้าง Cloudflare D1 (`tan-party-db`), นำ `database_id` จริงไปแทน placeholder ใน [`apps/api/wrangler.jsonc`](apps/api/wrangler.jsonc), และรัน `pnpm --filter @tan-party/api db:migrate:remote`
  3. สร้าง Cloudflare R2 bucket (`tan-party-photos`)
  4. ตั้ง `BETTER_AUTH_URL` และ Worker secrets (`BETTER_AUTH_SECRET`, `PROXY_SECRET`, และ optional `YOUTUBE_API_KEY`) แล้วรัน `pnpm --filter @tan-party/api deploy`
  5. Deploy `apps/web` ขึ้น Vercel พร้อมตั้ง `API_ORIGIN`, `NEXT_PUBLIC_WS_ORIGIN`, และ `PROXY_SECRET`

---

## 2. เอกสารอ้างอิงหลัก

| ไฟล์ | หน้าที่ |
| :--- | :--- |
| [`README.md`](README.md) | คู่มือติดตั้ง, รัน local, verification, load test และขั้นตอน deploy |
| [`PRODUCT.md`](PRODUCT.md) | ขอบเขตผลิตภัณฑ์, บทบาทผู้ใช้, โมดูล, Free-Tier Guardrails |
| [`DESIGN.md`](DESIGN.md) | Design System 2 พื้นผิว: Admin (Minimal Light/Dark) และ Live (Party Dark Stage) |
| [`AGENTS.md`](AGENTS.md) | กฎการพัฒนา, Clean Architecture, `EventRoomDO`, R2 Safety, React Stability |

---

## 3. คำสั่งสำคัญ

```bash
# ตรวจสอบครบทุก package
pnpm turbo run typecheck lint test build

# รัน migration ในเครื่อง
pnpm --filter @tan-party/api db:migrate:local

# ทดสอบโหลด 500 concurrent phones
pnpm --filter @tan-party/api load-test

# รัน local dev
pnpm dev
```
