# Design System — TAN PARTY

เอกสารนี้เป็น Single Source of Truth สำหรับงานออกแบบ UI/UX และ Styling ของ **TAN PARTY** ทุกหน้าจอโต้ตอบใช้ภาษาภาพ **Minimal (tan-pms)** ชุดเดียวกันทั้งหมด:

| พื้นผิว | ผู้ใช้ | ภาษาภาพ |
| :--- | :--- | :--- |
| **ทุกหน้าจอโต้ตอบ:** `/`, `/e/**`, `/login`, `/dashboard/**`, `/mc`, `/desk`, `/contest`, `/staff` | แขก, ผู้จัดงาน และทีมงาน | **Minimal (tan-pms)**: ขาว/ดำ/เทา, เส้นบาง 1px, แคปซูล, มุม `12px`, รองรับ Light/Dark |
| **จอโปรเจกเตอร์ & Live Overlay:** `/stage`, `GameGuest`, `WinDialog`, Live Spotlight Card | ผู้ชมในฮอลล์ / แขกขณะเล่นเกมสด | **Dark Stage (`#0b0b0b`)** + `.live.on-dark` + สีเน้นตามธีมงาน (`data-theme`) |

สีธีมของงาน (`--ribbon`, `--accent-*`) ใช้เฉพาะภายใน `.live` เท่านั้น ไม่เปลี่ยนโครงสีของหน้าเว็บหลัก, หลังบ้าน, Soundboard, หรือมือถือแขกปกติ

---

## 1. Color Tokens (`apps/web/src/app/globals.css`)

| Token | Light | Dark | `.on-dark` (Stage/Game Lock) | ใช้กับ |
| :--- | :--- | :--- | :--- | :--- |
| `--color-paper` | `#ffffff` | `#0a0a0a` | `#ffffff` (text) | พื้นหน้าและการ์ด |
| `--color-wash` | `#fafafa` | `#171717` | — | Sidebar, หัวตาราง, แถบสถานะ, การ์ดรอง |
| `--color-carbon` | `#000000` | `#ffffff` | `#000000` (ink on accent) | ข้อความหลัก, ปุ่มหลัก, เมนูที่เลือก |
| `--color-ink-muted` | `#6f6f6f` | `#a3a3a3` | `#a3a3a3` | ข้อความรอง (contrast ≥ 4.5:1) |
| `--color-line` / `--color-line-strong` | `#e5e5e5` / `#d4d4d4` | `#262626` / `#404040` | `#2a2a2a` / `#404040` | เส้นคั่น / ขอบปุ่มและช่องกรอก |
| `--color-scrim` / `--color-scrim-soft` | `rgb(0 0 0 / 0.6)` / `0.45` | คงเดิม | — | Backdrop ของ Dialog และ Mobile Drawer |
| `--color-live` | `#22c55e` | `#22c55e` | — | จุดสถานะเชื่อมต่อ (ต้องมีข้อความกำกับเสมอ) |
| `--color-ok` / `--color-ok-bg` | `#065f46` / `#dff7e2` | `#86efac` / `#0d2c1b` | — | มาแล้ว, อนุมัติแล้ว, พร้อม |
| `--color-warn` / `--color-warn-bg` | `#92400e` / `#fff2d5` | `#fde047` / `#332407` | — | รออนุมัติ, ยังไม่พร้อม |
| `--color-bad` / `--color-bad-bg` | `#b91c1c` / `#fdecec` | `#fca5a5` / `#3a1414` | — | จอหลุด, การกระทำที่ย้อนไม่ได้ |

- `.on-dark` ล็อก token พื้นดำ/หมึกขาวไว้เสมอ เพื่อไม่ให้หน้า `WinDialog`, `GameGuest`, และ `/stage` overlay กลับสีตาม `html[data-mode="dark"]`
- Light/Dark toggle สลับทันทีระหว่าง `light` และ `dark` ตามโหมดที่แสดงผลจริงอยู่ (ไม่มีคลิกว่าง)

### Per-Event Theme Presets (`.live[data-theme="..."]`)

| Preset | `--ribbon` | `--accent-primary` | `--accent-secondary` | `--accent-highlight` |
| :--- | :--- | :--- | :--- | :--- |
| `neon` (default) | `#4da2ff` | `#ffd731` | `#55db9c` | `#e9ccff` |
| `gala` | `#ffd731` | `#ffd731` | `#e9ccff` | `#fff3c4` |
| `tropical` | `#55db9c` | `#55db9c` | `#4da2ff` | `#ffd731` |
| `minimal` | `#cccccc` | `#ffffff` | `#e9e9e9` | `#ffffff` |

---

## 2. Typography (`apps/web/src/app/layout.tsx`)

- **Headings (`--font-round`):** `SF Pro Rounded`, `ui-rounded`, `Nunito`, `Noto Sans Thai` (weight `600`)
- **Body (`--font-sans`):** `ui-sans-serif, system-ui`, `Noto Sans Thai` (14px base, ข้อความรองขั้นต่ำ `12px`, input บนมือถือ `16px`)
- **Monospace (`--font-mono`):** `ui-monospace` + `tabular-nums` (รหัสงาน, PIN, เวลา, สถิติ)
- **Display (`--font-display`):** `Antonio` + `Noto Sans Thai` (ใช้เฉพาะโลโก้ `TAN PARTY` และหัวข้อซีนบน `.live` / Big Screen)

---

## 3. Shape, Layout & Components

- **Radius:** แคปซูล `9999px` สำหรับปุ่ม, input, select, segmented tabs, tag • `12px` สำหรับการ์ด, ตาราง, dialog, textarea, ปุ่มเปลี่ยนฉาก, และ soundboard pad
- **Shadows & Chrome:** Zero `box-shadow`, zero gradient text, zero glassmorphism, zero macOS traffic-light dots บน `EventLog`
- **Touch Targets:** Interactive controls บนมือถือ ≥ `44×44px` (`--ctl: 2.75rem`, `--field: 2.75rem`); Soundboard pads ≥ `80px` (`min-h-20`)
- **Loading & Empty States:** ใช้ Skeleton placeholders ใน `QueryGate` (พร้อมข้อความ slow-connection + retry หลัง 8s) แทน spinner เปล่า; empty state ใช้กรอบ dashed + `bg-wash`
- **Soundboard (Minimal):** พื้น `bg-paper` ขอบ `border-line-strong` ใช้จุดสีสถานะขนาด 8px บอกหมวดเสียง (`hype`/`win`/`comedy`/`alert`) คู่กับ pill hotkey `1–8` และสวิตช์เปิด/ปิด Hotkeys (หยุดทำงานอัตโนมัติเมื่อเปิด Dialog/Popover หรือโฟกัสในปุ่ม/input)
- **Prep vs Live Separation:**
  - `/dashboard/[eventId]/program`: **โหมดเตรียมข้อมูล (`mode="prep"`)** สำหรับ CRUD ลำดับงาน, รางวัล, หมวดโหวต, คำถามควิซ, และทดลองฟังเสียงบนเครื่องเท่านั้น (เปิดยิงสดได้เฉพาะงาน `isRehearsal`)
  - `/mc/[eventId]`: **โหมดควบคุมสด (`mode="live"`)**Layout 2 คอลัมน์สมดุล (Stage Preview + 7 Scenes ด้านซ้าย, Panel ควบคุมด้านขวา) + Soundboard เต็มความกว้างด้านล่าง พร้อม Panic Bar เดียว (`หยุดเสียง` / `ซ่อน Wall`)
  - Destructive live actions (`End Game`, `Reset Quiz Scores`, `Remove Cue`, `Redraw`, `Revoke PIN`, `Delete`) ต้องผ่าน `ConfirmDialog` เสมอ

---

## 4. Motion & Accessibility

- `--animate-pop`: `240ms cubic-bezier(0.22, 1, 0.36, 1)` (exponential ease-out, ไม่มี bounce/overshoot)
- Focus ring: `2px solid #3b82f6` (`#ffffff` ภายใน `.on-dark`), `outline-offset: 2px`
- `GameGuest` ใช้ native `<dialog>` พร้อม focus trap, scroll lock, และปุ่มย่อเป็น pill `"กลับเข้าเกม"` ให้แขกไม่ถูกขังเต็มจอ
- `EventShell` mount `<Rail />` เพียงชุดเดียวบน DOM (mobile drawer mount เฉพาะตอนเปิด) และ `<Menu>` รองรับ `role="menu"`, viewport clamping และ Arrow/Home/End keys
- ปุ่ม Reaction Emoji ทุกปุ่มมี `aria-label` สองภาษา (`th`/`en`) และตารางสิทธิ์บทบาทใน `/staff` พับเก็บใน `<details>` พร้อม `sr-only` ทุกช่อง
- Big Screen (`/stage`): `.stage-canvas` ใช้ `@container` + `cqw` ทำให้ Preview และโปรเจกเตอร์ตรงกัน 1:1; QR Code ในซีน Karaoke กว้าง `16cqw` เพื่อสแกนจากท้ายห้องได้ชัดเจน
