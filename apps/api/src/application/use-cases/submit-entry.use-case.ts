import { MAX_PHOTO_BYTES } from "@tan-party/contracts";
import {
  ConflictError,
  TooManyAttemptsError,
  ValidationError
} from "../../domain/errors/domain-error.js";
import type { ContestRepository, PhotoStoragePort } from "../ports/contest.js";
import type { EventRoomPort } from "../ports/event-room.port.js";
import { detectPhotoType } from "../utils/photo-type.js";

const UPLOADS_PER_GUEST = 10;

export class SubmitEntryUseCase {
  constructor(
    private readonly contest: ContestRepository,
    private readonly photos: PhotoStoragePort,
    private readonly room: EventRoomPort
  ) {}

  /** The team already chose this photo, so it needs no second approval. */
  async byStaff(eventId: string, name: string, bytes: Uint8Array): Promise<void> {
    await this.save(eventId, { guestId: null, name, status: "APPROVED" }, bytes);
  }

  /** Guests may replace their photo until it is approved; after that, votes belong to it. */
  async byGuest(eventId: string, guest: { id: string; name: string }, bytes: Uint8Array): Promise<void> {
    if (!(await this.room.allowAttempt(eventId, `photo:${guest.id}`, UPLOADS_PER_GUEST))) {
      throw new TooManyAttemptsError();
    }
    const previous = await this.contest.findEntryByGuest(eventId, guest.id);
    if (previous?.status === "APPROVED") throw alreadyApproved();
    await this.save(eventId, { guestId: guest.id, name: guest.name, status: "PENDING" }, bytes);
    if (previous) await this.photos.remove(eventId, previous.photoId);
  }

  private async save(
    eventId: string,
    entry: { guestId: string | null; name: string; status: "APPROVED" | "PENDING" },
    bytes: Uint8Array
  ): Promise<void> {
    const type = detectPhotoType(bytes);
    if (!type || bytes.byteLength > MAX_PHOTO_BYTES) {
      throw new ValidationError(
        "ใช้รูป JPG, PNG หรือ WebP ขนาดไม่เกิน 2 MB",
        "Use a JPG, PNG or WebP photo up to 2 MB",
        "INVALID_PHOTO"
      );
    }
    const photoId = crypto.randomUUID();
    await this.photos.put(eventId, photoId, bytes, type);
    if (!(await this.contest.saveEntry(eventId, { ...entry, photoId }))) {
      await this.photos.remove(eventId, photoId);
      throw alreadyApproved();
    }
  }
}

const alreadyApproved = () =>
  new ConflictError(
    "รูปของคุณเข้าประกวดแล้ว เปลี่ยนรูปไม่ได้",
    "Your photo is already in the contest and cannot be changed",
    "ENTRY_APPROVED"
  );
