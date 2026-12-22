import type { JoinEventInput } from "@tan-party/contracts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyAttemptsError
} from "../../domain/errors/domain-error.js";
import type { EventRoomPort } from "../ports/event-room.port.js";
import type { EventRecord, GuestRepository } from "../ports/repositories.js";

/** Wrong codes allowed per address in 10 minutes. High because guests share the venue Wi-Fi. */
const CODE_ATTEMPTS = 60;

export class JoinEventUseCase {
  constructor(
    private readonly guests: GuestRepository,
    private readonly room: EventRoomPort
  ) {}

  /** Checks the guest in and binds them to this browser. */
  async execute(
    event: EventRecord,
    input: JoinEventInput,
    clientKey: string
  ): Promise<{ guestId: string; deviceId: string }> {
    const deviceId = crypto.randomUUID();
    let guestId: string;

    if (input.mode === "OPEN") {
      if (!event.openJoin) {
        throw new ForbiddenError("งานนี้เข้าได้เฉพาะผู้มีรายชื่อ", "This event is for listed guests only");
      }
      guestId = await this.guests.createOpen(event.id, input.name, deviceId);
    } else {
      if (input.mode !== event.checkinMode) {
        throw new ForbiddenError("วิธีเช็กอินนี้ไม่เปิดใช้ในงานนี้", "This check-in method is not enabled");
      }
      const attemptKey = `join:${clientKey}`;
      if (
        input.mode === "CODE" &&
        !(await this.room.allowAttempt(event.id, attemptKey, CODE_ATTEMPTS))
      ) {
        throw new TooManyAttemptsError();
      }
      const guest =
        input.mode === "NAME"
          ? await this.guests.findById(event.id, input.guestId)
          : await this.guests.findByCode(event.id, input.code);
      if (!guest) {
        throw new NotFoundError("ไม่พบชื่อหรือรหัสนี้ในรายชื่อ", "No guest matches this name or code");
      }
      if (input.mode === "CODE") await this.room.refundAttempt(event.id, attemptKey);
      if (!(await this.guests.claim(event.id, guest.id, deviceId))) {
        throw new ConflictError(
          "ชื่อนี้เช็กอินจากเครื่องอื่นแล้ว หากเป็นคุณ กรุณาติดต่อจุดลงทะเบียน",
          "This guest already joined on another device. Please ask the check-in desk.",
          "GUEST_ALREADY_CLAIMED"
        );
      }
      guestId = guest.id;
    }

    await this.room.publishCounts(event.id, await this.guests.counts(event.id));
    return { guestId, deviceId };
  }
}
