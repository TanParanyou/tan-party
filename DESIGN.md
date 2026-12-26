# Design System — TAN PARTY

เอกสารนี้เป็น Single Source of Truth สำหรับงานออกแบบ UI/UX และ Styling ของ **TAN PARTY** ทุกหน้าจอโต้ตอบใช้ภาษาภาพ **Minimal (tan-pms)** ชุดเดียวกันทั้งหมด:

| พื้นผิว | ผู้ใช้ | ภาษาภาพ | อ่านหัวข้อ |
| :--- | :--- | :--- | :--- |
| **ทุกหน้าจอโต้ตอบ:** `/`, `/e/**`, `/login`, `/dashboard/**`, `/mc`, `/desk`, `/contest`, `/staff` | แขก, ผู้จัดงาน และทีมงาน | **Minimal (tan-pms)**: ขาว/ดำ/เทา, เส้นบาง, แคปซูล, มุม `12px`, รองรับ Light/Dark/System | **0** และ 5.2 |
| **จอโปรเจกเตอร์ & Live Overlay:** `/stage`, Soundboard pads, เกมเต็มจอ | ผู้ชมในฮอลล์ | **Dark Stage (`#0b0b0b`)** + สีเน้นตามธีมงาน เพื่อให้อ่านชัดในห้องมืด โดยใช้การ์ด/ฟอนต์ชุดเดียวกัน | 1–4, 5.1 |

สีธีมของงาน (`--ribbon`, `--accent-*`) ใช้เฉพาะภายใน `.live` (จอโปรเจกเตอร์ `/stage`, ปุ่ม Soundboard และเอฟเฟกต์เกมสด) เท่านั้น ไม่เปลี่ยนโครงสีของหน้าเว็บหลักหรือมือถือแขก

Prototype: หลังบ้าน [`mock-ui/admin.html`](mock-ui/admin.html) • หน้างาน [`mock-ui/index.html`](mock-ui/index.html) (ส่วน MC ในไฟล์นี้ถูกแทนด้วยหัวข้อ 0) • ทางเลือกที่ไม่ได้ใช้: [`mock-ui/directions.html`](mock-ui/directions.html)

---

## 0. หลังบ้าน (Admin): มาตรฐานเดียวกับ tan-pms

ต้นฉบับคือ `design.md` ของโปรเจกต์ `tan-pms` ค่าที่ใช้ในโปรเจกต์นี้มีดังนี้

### 0.1 Tokens

| Token | Light | Dark | ใช้กับ |
| :--- | :--- | :--- | :--- |
| `canvas` | `#ffffff` | `#0a0a0a` | พื้นหน้าและการ์ด |
| `surface-soft` | `#fafafa` | `#171717` | เมนูซ้าย, หัวตาราง, แถบสถานะ, แท็บ |
| `ink` / `primary` | `#000000` | `#ffffff` | ข้อความหลัก, ปุ่มหลัก, เมนูที่เลือก |
| `charcoal` | `#525252` | `#d4d4d4` | ข้อความในแถบสถานะ, hover ของปุ่มหลัก |
| `body` | `#737373` | `#a3a3a3` | ข้อความรอง (สีอ่อนสุดที่ใช้กับข้อความได้) |
| `hairline` / `hairline-strong` | `#e5e5e5` / `#d4d4d4` | `#262626` / `#404040` | เส้นคั่นและขอบการ์ด / ขอบปุ่มและช่องกรอก |
| `success` | `#065f46` บน `#dff7e2` | `#6ee7b7` บน `#0d2c1b` | มาแล้ว, อนุมัติแล้ว, พร้อม |
| `warning` | `#92400e` บน `#fff2d5` | `#fcd34d` บน `#332407` | รออนุมัติ, ยังไม่พร้อม |
| `destructive` | `#b91c1c` บน `#fdecec` | `#fca5a5` บน `#3a1414` | จอหลุด, การกระทำที่ย้อนไม่ได้ |
| `live` | `#27c93f` | `#27c93f` | จุดสถานะเชื่อมต่อ (ต้องมีข้อความกำกับเสมอ) |

- สีมีไว้บอกสถานะเท่านั้น ไม่ใช้ตกแต่ง
- ค่าเริ่มต้นเป็น Light และสลับ Light / Dark / System ได้ เพราะทีมงานใช้หน้านี้ในห้องมืด

### 0.2 Typography

- หัวข้อ: `SF Pro Rounded`, สำรอง `Nunito` + `Noto Sans Thai` น้ำหนัก 600 (`h1` 24px, `h2` 16–18px)
- เนื้อหา: `ui-sans-serif, system-ui` + `Noto Sans Thai` ขนาด 14px, ข้อความรองขั้นต่ำ 12px, input บนมือถือ 16px
- รหัสงาน, PIN, เวลา, ตัวเลขสถิติ: `ui-monospace` + `tabular-nums`
- `Antonio` ใช้ได้เฉพาะโลโก้ TAN PARTY และภาพตัวอย่างจอใหญ่

### 0.3 Shape & Components

- **ทรงแคปซูล `9999px`:** ปุ่ม, input, select, แท็บ, เมนู, badge • **มุม `12px`:** การ์ด, ตาราง, dialog, textarea, ปุ่มเปลี่ยนฉาก
- ไม่มีเงาและ gradient ห้ามซ้อนการ์ดในการ์ด ให้ใช้เส้นคั่นแทน
- **ปุ่ม:** สูง 36px (มือถือและจอสัมผัส เช่น แท็บเล็ตที่โต๊ะ MC 44px) ปุ่มหลักพื้นดำ ปุ่มรองขอบบาง ปุ่มหลักของเนื้อหามีได้ 1 ปุ่มต่อส่วน • **Input:** สูง 40px (มือถือ 44px)
- **แท็บ/ตัวกรอง:** ราง `surface-soft` ตัวที่เลือกพื้นดำตัวขาว
- **ตาราง:** หัว `surface-soft` 12px แถวสูง 52px มีค้นหา กรอง และแบ่งหน้า บนมือถือเปลี่ยนเป็นรายการ
- **Terminal card:** จุด 3 สี + monospace ใช้กับบันทึกเหตุการณ์เท่านั้น
- **พื้นดำเข้ม:** ไม่เกิน 1 จุดต่อหน้า หน้า Monitor ใช้สิทธิ์นี้กับภาพตัวอย่างจอใหญ่

### 0.4 โครงหน้า

- **เดสก์ท็อป:** เมนูซ้าย 240px (ตัวสลับงาน + เมนู) • แถบบน (breadcrumb, เปิดจอใหญ่, หน้าควบคุม MC) • แถบสถานะล่าง 32px (รหัสงาน, มือถือออนไลน์, เช็กอิน, สถานะจอใหญ่, เวลา)
- **มือถือ:** แท็บล่าง 5 ช่อง ช่องสุดท้าย “เพิ่มเติม” เปิดเมนูเต็ม
- **เมนู:** ภาพรวม, Monitor งานสด, แขก, ผู้เข้าประกวด, ทีมงานและ PIN, สรุปงาน, ตั้งค่า

**ในโค้ด (`globals.css`):** `.admin` ครอบทุกหน้าของทีมงาน (`AdminSurface`) และเปลี่ยนค่า token ให้คอมโพเนนต์ชุดเดียวกับ Live • `.live` คืนค่า Live ให้ภาพตัวอย่างจอใหญ่และปุ่มกระดานเสียง • โหมดมืดใช้ `data-mode` บน `<html>` เก็บใน `localStorage`

### 0.5 Monitor งานสด

หน้าเดียวที่ผู้จัดงานเปิดค้างไว้ตลอดงาน ต้องตอบได้ว่า “ตอนนี้เกิดอะไร มีอะไรต้องจัดการ และต่อไปคืออะไร”

1. **แถบเตือน** แสดงเฉพาะเมื่อมีปัญหา เช่น จอใหญ่หลุด พร้อมปุ่มแก้
2. **ตัวเลขสด:** มือถือออนไลน์, เช็กอิน, รออนุมัติ, รางวัลรอมอบ, สถานะจอใหญ่
3. **บนจอใหญ่ตอนนี้:** ภาพจริงจาก `StageCanvas`, ปุ่มเปลี่ยนฉาก 7 ฉาก, รายละเอียดของฉากที่กำลังแสดง
4. **ลำดับงาน:** ขั้นที่กำลังแสดง และปุ่ม “ถัดไป” ปุ่มเดียว
5. **รออนุมัติ:** รวม Wall, เพลง และผู้เข้าประกวดไว้คิวเดียว อนุมัติหรือปฏิเสธได้ในแถว
6. **การเช็กอิน:** แยกตามแผนก และจำนวนที่มาถึงตามเวลา
7. **บันทึกเหตุการณ์** และปุ่มฉุกเฉิน หยุดเสียง / ซ่อน Wall ที่หัวหน้า

การจับรางวัลและประกาศผลโหวตทำที่หน้า MC เท่านั้น เพื่อไม่ให้สองคนกดซ้อนกัน

---

## 1. Principles (Live)

> หัวข้อ 1–4 ใช้กับพื้นผิว Live เท่านั้น หลังบ้านใช้หัวข้อ 0

| สิ่งที่ปฏิเสธ | มาตรฐาน TAN PARTY |
| :--- | :--- |
| Emoji แทนไอคอนปุ่ม/เมนู/แท็บ | **Pure SVG Stroke Icons** (`lucide-react`, `stroke-width: 2–2.2`, round caps) — Emoji ใช้ได้เฉพาะ **Reaction Sticker ของแขก** |
| เงาฟุ้งและ Gradient ไล่สี | **Zero `box-shadow` & Zero Gradients** — สีพื้นทึบ + ขอบ `1px solid #000` (ยกเว้นวงล้อ Lucky Draw ที่เป็นช่องสีด้วย `conic-gradient`) |
| การ์ดซ้อนการ์ด / แถวรายการแยกกล่อง | **2-Line List Rows ใน `list-group`** (กรอบเดียว คั่นด้วยเส้นดำ) และใน MC แยกโซนด้วยเส้นคั่น ไม่ใช่การ์ด |
| ความสนุกกระจายทุกจุดจนรก | **สนุกจุดเดียวต่อจอ:** หัวข้อซีน Antonio บนริบบิ้น (จอใหญ่), Pad สติกเกอร์ (MC), แท็บ active แบบ pill สี (แขก) — ที่เหลือเรียบ |
| จอสว่างแยงตาในห้องมืด | ทุกพื้นผิว **Live** (Big Screen, Live Takeover บนมือถือ) ใช้ **Dark Stage `#0b0b0b`** แบบ Daily Triage ของ tan-home |
| ปุ่มเล็กกดพลาด | Touch target ≥ `44×44px`, Soundboard pad ≥ `64×64px` (ใช้จริง `80px`) |

---

## 2. Color Tokens

### 2.1 Base (เหมือน tan-home)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--color-carbon` | `#000000` | ข้อความหลัก, ขอบ `1px` ทุกชิ้น, Primary CTA (ตัวหนังสือขาว) |
| `--color-paper-white` | `#ffffff` | พื้นการ์ด/รายการ/ปุ่มรอง |
| `--color-soft-mist` | `#e9e9e9` | พื้นหลังหน้า, สถานะ Hidden |
| `--color-concrete-gray` | `#cccccc` | ตัวแบ่ง/ธีม Minimal |
| `--color-ink-muted` | `#3b4652` | ข้อความรองบนพื้นสว่าง (≥ 4.5:1) |
| `--color-triage-bg` | `#0b0b0b` | พื้น Dark Stage (Big Screen, Live Takeover) |
| `--color-triage-surface` | `#181818` | แผงบน Dark Stage (ticker, player, bingo cell) |
| Sticker `sunburst` | `#ffd731` | ซีนที่ออกจอ, ผู้ชนะ, Pad หมวด Hype |
| Sticker `mint-pop` | `#55db9c` | สำเร็จ/ขึ้นจอแล้ว, Pad หมวด Win |
| Sticker `lavender` | `#e9ccff` | Pad หมวด Comedy, การ์ดสติกเกอร์ |
| Sticker `electric-blue` | `#4da2ff` | **ริบบิ้น/แถบความคืบหน้าเท่านั้น** (ไม่ใช้เป็นสีปุ่ม) |
| `--danger` (`ember`) | `#fb4903` | Tally "ออกจอ", Stop All, Pad หมวด Alert (ตัวหนังสือดำ) |

> สติกเกอร์ทุกสีใช้ **ตัวหนังสือดำ** เสมอ

### 2.2 Per-Event Theme Presets
Preset ไม่เปลี่ยนโครงสร้าง — สลับแค่ `--wash` (แถบหัว/พื้น Band), `--ribbon` และชุดสติกเกอร์ `--accent-*`

| Preset | `--wash` | `--ribbon` | `--accent-primary` | `--accent-secondary` | `--accent-highlight` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Neon` (default) | `#dceeff` | `#4da2ff` | `#ffd731` | `#55db9c` | `#e9ccff` |
| `Gala` | `#fff3c4` | `#ffd731` | `#ffd731` | `#e9ccff` | `#fff3c4` |
| `Tropical` | `#d6f6e6` | `#55db9c` | `#55db9c` | `#4da2ff` | `#ffd731` |
| `Minimal` | `#e9e9e9` | `#cccccc` | `#ffffff` | `#e9e9e9` | `#ffffff` |

---

## 3. Typography

- **Display (`--font-display`):** `Antonio` 700, uppercase, `line-height: 0.82`, `letter-spacing: -0.02em` — ใช้กับหัวข้อซีนบนจอใหญ่ (`LIVE WALL`, `LUCKY DRAW`, `BEST DRESSED`), ชื่อผู้ชนะ, เลขบิงโก, คะแนนโพเดียม และนาฬิกาเกม (Antonio ไม่มีอักษรไทย → หัวข้อซีนเป็นภาษาอังกฤษทั้งสองภาษา เหมือน `TODAY` ของ tan-home)
- **UI & Thai (`--font-sans`):** `DM Sans` + `IBM Plex Sans Thai` weight `500`/`700` (ห้ามใช้ `Inter`)
- Body `15px`, รองขั้นต่ำ `12px`, input `16px`; ตัวเลขทั้งหมดใช้ `tabular-nums`
- หัวข้อ section เป็น sentence case `15px` bold — ไม่ใช้ ALL CAPS tracking

---

## 4. Shape & Components

- **รอบมุม:** การ์ด/รายการ `18px`, แผง/Sheet `20px`, ปุ่ม/Pill/Input/Badge `rounded-full` (`1600px`)
- **ปุ่ม:** Primary = พื้นดำตัวขาว; รอง = ขาวขอบดำ; สถานะ = สติกเกอร์สี; ขั้นต่ำ `44px`
- **Status pill:** `ขึ้นจอแล้ว` (mint), `รออนุมัติ` (sunburst), `ซ่อนแล้ว` (mist + ขีดฆ่า) — แปลครบ `th/en`
- **Tally "ออกจอ":** pill สี ember มีจุดดำกะพริบ บนหัวแผง Big Screen + จุด ember บนปุ่มซีนที่ active ใน MC
- **Sticker บน Dark Stage:** การ์ดสีทึบไม่มีขอบ เอียง `±0.4–1.5deg` สลับกัน (Wall, รูป, ผู้เข้าประกวด, ช่องสล็อตผู้โชคดี)

---

## 5. 3-View Layout

### 5.1 Big Screen (`16:9`, Dark Stage)
- `.stage-canvas` เป็น `container-type: inline-size`; **ทุกขนาดใช้หน่วย `cqw`** ให้ทั้งภาพขยายตามจอโปรเจกเตอร์ (ข้อความ Wall ≈ `2.8cqw` ≈ 54px บนจอ 1920)
- **Hero:** หัวข้อซีน Antonio `5.6cqw` (ใหญ่กว่านี้รายชื่อผู้ได้รางวัล 10 คนและกระดานคะแนนจะล้นจอ) วางบนริบบิ้น SVG สี `--ribbon` + แถว meta (`LIVE`, ชื่องาน, จำนวนเช็กอิน)
- **QR sticker สีขาว** มุมขวาบนคงอยู่ทุกซีน
- **Bottom ticker** pill `#181818`: `กำลังร้อง` / `คิวถัดไป` แยกสองช่อง
- Reaction Emoji ลอย + Confetti (ชิ้นสติกเกอร์มีขอบดำ)

### 5.2 MC Console (หลังบ้าน, ใช้หัวข้อ 0)
1. โครง สี และปุ่มทั้งหมดใช้มาตรฐานหลังบ้าน พร้อมทางกลับไปหน้าจัดการงาน
2. **สลับซีน** ปุ่มมุม `12px` ซีนที่ออกจอพื้นดำตัวขาว + จุด ember
3. **Soundboard:** ข้อยกเว้นเดียวที่ใช้สีสติกเกอร์ในหลังบ้าน เพราะ MC ต้องแยกหมวดเสียงได้ในพริบตา ปุ่ม ≥ `64×64px`, hotkey เป็น pill ขาว, กดแล้วกลับสีเป็นดำ, ปุ่ม `หยุดเสียง` สี ember
4. **Context panel** ตามซีน + Moderation เป็นรายการคั่นด้วยเส้น

### 5.3 Guest Mobile (สว่าง, Live Takeover มืด)
1. Header `--wash` ชื่อ/โต๊ะ + pill `เช็กอินแล้ว`
2. ฟอร์มใน Band `--wash` ขอบดำ, รายการใน `list-group`
3. Reaction dock ปุ่มวงกลมขาวขอบดำ `52×44px`
4. Bottom nav `64px`: แท็บ active = ไอคอนใน pill สติกเกอร์ `--accent-primary`
5. **Live Takeover** = Dark Stage ของแขก (Shake pad สติกเกอร์ sunburst, ตัวเลข Antonio, Quiz 4 สีสติกเกอร์, Bingo cell มืด/ติ๊กแล้วเป็น sunburst)

---

## 6. Motion, Audio & Accessibility

- Animate เฉพาะ `transform` / `opacity`; รองรับ `prefers-reduced-motion`
- Motion ที่ไม่ได้มาจากผู้ใช้มีแค่: จุด tally กะพริบ, Emoji ลอย, Confetti ตอนประกาศผล
- Focus ring `2px` ดำ (ขาวบน Dark Stage), offset `2px`
- Soundboard ใช้ Web Audio `AudioBuffer` pre-cache + iOS audio unlock จากการแตะครั้งแรก
- `Shake Race` ขอ `DeviceMotionEvent.requestPermission()` บน iOS และมีปุ่ม Tap รัวสำรองเสมอ
- Modal/Drawer: ref-counted scroll lock, โครง `flex flex-col overflow-hidden` (`shrink-0` header/footer, `min-h-0 flex-1 overflow-y-auto` body)
