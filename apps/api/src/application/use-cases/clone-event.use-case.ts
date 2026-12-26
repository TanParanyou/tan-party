import type { FileStoragePort } from "../ports/contest.js";
import type { EventRoomPort, RoomPlayer } from "../ports/event-room.port.js";
import type { EventRecord, EventSetupRepository } from "../ports/repositories.js";
import { createEventCode } from "../utils/crypto.js";

const BOT_NAMES = [
  "มะลิ", "ก้อง", "ฟ้า", "ต้น", "ใบเตย", "ปอนด์", "แพรว", "โอ๊ต", "น้ำหวาน", "บอส",
  "พลอย", "เจมส์", "มุก", "แทน", "ข้าวฟ่าง", "ไผ่", "จูน", "เบนซ์", "ออม", "ภูมิ",
  "เมย์", "นนท์", "ปลา", "กันต์", "อิ๋ว", "ธาม", "ฝน", "ตั้ม", "แนน", "วิน"
];
const BOT_POSTS = [
  "สุขสันต์วันปาร์ตี้!",
  "โต๊ะ 1 พร้อมมาก",
  "ขอเพลงสนุก ๆ หน่อย",
  "Best team ever",
  "ใครจะได้รางวัลใหญ่",
  "ขอบคุณทีมงานทุกคน"
];

/** Copies what the organizer prepared. Guests, results, photos of people and PINs stay behind. */
export class CloneEventUseCase {
  constructor(
    private readonly setup: EventSetupRepository,
    private readonly room: EventRoomPort,
    private readonly files: {
      logos: FileStoragePort;
      sounds: FileStoragePort;
      prizes: FileStoragePort;
      backdrops: FileStoragePort;
    }
  ) {}

  async execute(source: EventRecord, rehearsal: boolean): Promise<EventRecord> {
    const suffix = rehearsal ? { th: "(ซ้อม)", en: "(rehearsal)" } : { th: "(สำเนา)", en: "(copy)" };
    const event: EventRecord = {
      ...source,
      id: crypto.randomUUID(),
      code: createEventCode(),
      name: { th: `${source.name.th} ${suffix.th}`, en: `${source.name.en} ${suffix.en}` },
      isRehearsal: rehearsal,
      // A copy is for the next party, on another day
      eventDate: rehearsal ? source.eventDate : null,
      createdAt: new Date()
    };
    const { sounds, prizePhotos, backdrops } = await this.setup.copy(source.id, event);
    const copies = [
      ...(source.logoId ? [this.files.logos.copy(source.id, source.logoId, event.id, source.logoId)] : []),
      ...prizePhotos.map((id) => this.files.prizes.copy(source.id, id, event.id, id)),
      ...sounds.map(({ from, to }) => this.files.sounds.copy(source.id, from, event.id, to)),
      ...backdrops.map(({ from, to }) => this.files.backdrops.copy(source.id, from, event.id, to))
    ];
    await Promise.all(copies);
    if (rehearsal) {
      const bots: RoomPlayer[] = BOT_NAMES.map((name, i) => ({
        id: crypto.randomUUID(),
        name,
        table: String((i % 5) + 1),
        department: ["Sales", "IT", "HR"][i % 3] ?? null
      }));
      await this.setup.addBots(event.id, bots, BOT_POSTS);
      await this.room.setBots(event.id, bots);
      await this.room.publishCounts(event.id, { total: bots.length, checkedIn: bots.length });
    }
    return event;
  }
}
