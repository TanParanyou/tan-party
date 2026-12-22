# Design System — TAN PARTY (tan-home Slush × Squint, Party Edition)

เอกสารนี้เป็น Single Source of Truth สำหรับงานออกแบบ UI/UX และ Styling ของ **TAN PARTY** โดยใช้ภาษาภาพเดียวกับ **TAN HOME** (`/Users/syaco/Documents/development/tan-home/DESIGN.md`): พื้นกระดาษสีอ่อนเป็น Band, ขอบดำ `1px`, สติกเกอร์สีทึบ, ตัวหัวข้อ Antonio แบบอัดแน่น และริบบิ้นเป่าลม — ปรับให้ใช้งานในงานเลี้ยงกลางคืนได้ด้วย **Dark Stage แบบ Daily Triage** สำหรับทุกพื้นผิวที่ "กำลังสด"

อ้างอิง Prototype: [`mock-ui/index.html`](mock-ui/index.html) • ทางเลือกที่ไม่ได้ใช้: [`mock-ui/directions.html`](mock-ui/directions.html)

---

## 1. Principles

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

### 5.2 MC / Admin Console (สว่าง)
1. หัวแผง `--wash` + จำนวนออนไลน์
2. **สลับซีน** การ์ด `18px` 4×2, ซีนที่ออกจอเป็นสติกเกอร์ `--accent-primary` + จุด ember
3. **Soundboard:** Pad สติกเกอร์ทึบตามหมวด, hotkey เป็น pill ขาว, กดแล้ว **กลับสีเป็นดำ** (feedback ชัดโดยไม่ใช้เงา), legend สีหมวดใต้แผง, ปุ่ม `หยุดเสียง` สี ember
4. **Context panel** ตามซีน + Moderation ใน `list-group`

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
