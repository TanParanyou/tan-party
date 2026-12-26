import type {
  AuditEntry,
  DrawHistory,
  EventSummary,
  EventTeam,
  Guest,
  GuestImportRow,
  GuestSearchResult,
  LocalizedText,
  MemberRole,
  Prize,
  PrizePool,
  PublicEvent,
  StaffRole,
  UpdateEventInput
} from "@tan-party/contracts";
import type { RoomPlayer } from "./event-room.port.js";

export interface EventRecord extends PublicEvent {
  ownerId: string;
  blockedWords: string[];
  createdAt: Date;
}

export interface GuestRecord extends Guest {
  deviceId: string | null;
}

export const toPlayer = (guest: GuestRecord): RoomPlayer => ({
  id: guest.id,
  name: guest.name,
  table: guest.tableNo,
  department: guest.department
});

export type NewAudit = Pick<AuditEntry, "action" | "actor" | "detail">;

export interface NewWinner {
  id: string;
  guestId: string;
  slot: number;
}

/** Every method is scoped by eventId so one event can never read or change another. */
export interface EventRepository {
  create(event: EventRecord): Promise<void>;
  findById(eventId: string): Promise<EventRecord | null>;
  findByCode(code: string): Promise<EventRecord | null>;
  /** Lists events the user owns or belongs to as an invited team member, including their role. */
  listForUser(userId: string): Promise<EventSummary[]>;
  update(eventId: string, patch: UpdateEventInput, actor?: string): Promise<void>;
  listAudit(eventId: string, limit?: number): Promise<AuditEntry[]>;
  setLogo(eventId: string, logoId: string | null): Promise<void>;
  /** Replaces the role's PIN; the new row id invalidates tokens issued for the old one. */
  replaceStaffPin(eventId: string, role: StaffRole, pinHash: string, actor: string): Promise<void>;
  /** Deletes the active PIN for a role so existing staff tokens stop working immediately. */
  revokeStaffPin(eventId: string, role: StaffRole, actor: string): Promise<boolean>;
  findStaffByPin(eventId: string, pinHash: string): Promise<{ id: string; role: StaffRole } | null>;
  listStaff(eventId: string): Promise<{ id: string; role: StaffRole }[]>;
  /* ---------- Account-based team members ---------- */
  findMember(eventId: string, userId: string): Promise<{ role: MemberRole } | null>;
  findUserByEmail(email: string): Promise<{ id: string; name: string; email: string } | null>;
  getTeam(eventId: string): Promise<EventTeam | null>;
  addMember(eventId: string, userId: string, userName: string, role: MemberRole, actor: string): Promise<boolean>;
  updateMemberRole(eventId: string, userId: string, role: MemberRole, actor: string): Promise<boolean>;
  removeMember(eventId: string, userId: string, actor: string): Promise<boolean>;
  /** Deletes the event and everything in it. */
  remove(eventId: string): Promise<void>;
}

export interface EventSetupRepository {
  /** Creates `event` with the source's prizes, vote categories, questions, sounds and run of show. */
  copy(
    fromId: string,
    event: EventRecord
  ): Promise<{
    sounds: { from: string; to: string }[];
    prizePhotos: string[];
    backdrops: { from: string; to: string }[];
  }>;
  /** Simulated guests, already checked in, with one wall post each for the first few. */
  addBots(eventId: string, bots: RoomPlayer[], posts: string[]): Promise<void>;
}

export interface GuestRepository {
  importRows(eventId: string, rows: GuestImportRow[]): Promise<void>;
  /** Adds a single guest (VIP or walk-in). Returns null when the code is already used in this event. */
  createOne(eventId: string, row: GuestImportRow & { checkedIn: boolean }): Promise<Guest | null>;
  update(
    eventId: string,
    guestId: string,
    row: GuestImportRow,
    actor: string
  ): Promise<"OK" | "NOT_FOUND" | "DUPLICATE_CODE">;
  remove(eventId: string, guestId: string, actor: string): Promise<"OK" | "NOT_FOUND" | "IN_USE">;
  bulkCheckin(eventId: string, ids: string[], checkedIn: boolean): Promise<number>;
  bulkDelete(
    eventId: string,
    ids: string[],
    actor: string
  ): Promise<{ affected: number; skipped: number }>;
  list(eventId: string): Promise<Guest[]>;
  departments(eventId: string): Promise<string[]>;
  counts(eventId: string): Promise<{ total: number; checkedIn: number }>;
  /** Random names for the spinning reel and wheel. Decoration only, never the draw itself. */
  sampleNames(eventId: string, limit: number): Promise<string[]>;
  search(eventId: string, query: string): Promise<GuestSearchResult[]>;
  findById(eventId: string, guestId: string): Promise<GuestRecord | null>;
  findByCode(eventId: string, code: string): Promise<GuestRecord | null>;
  createOpen(eventId: string, name: string, deviceId: string): Promise<string>;
  /** Binds the guest to one device and checks them in. False when another device already did. */
  claim(eventId: string, guestId: string, deviceId: string): Promise<boolean>;
  setCheckin(eventId: string, guestId: string, checkedIn: boolean): Promise<boolean>;
  resetDevice(eventId: string, guestId: string, actor: string): Promise<boolean>;
}

export interface DrawRepository {
  listPrizes(eventId: string): Promise<Prize[]>;
  findPrize(eventId: string, prizeId: string): Promise<Prize | null>;
  createPrize(
    eventId: string,
    prize: { name: LocalizedText; quantity: number; pool: PrizePool; department: string | null }
  ): Promise<string>;
  updatePrize(
    eventId: string,
    prizeId: string,
    prize: { name: LocalizedText; quantity: number; pool: PrizePool; department: string | null }
  ): Promise<"OK" | "NOT_FOUND" | "QUANTITY_BELOW_WON">;
  /** False when the prize does not exist or already has winners. */
  deletePrize(eventId: string, prizeId: string): Promise<boolean>;
  /** Returns the replaced photo, or false when the prize does not exist. */
  setPrizePhoto(eventId: string, prizeId: string, photoId: string): Promise<{ previous: string | null } | false>;
  usedSlots(eventId: string, prizeId: string): Promise<number[]>;
  /** Guests in the prize's pool who have never been drawn in this event. */
  eligible(eventId: string, prize: Prize): Promise<EligibleGuest[]>;
  findWinner(eventId: string, winnerId: string): Promise<ActiveWinner | null>;
  /** Atomic. Returns false when a concurrent draw took the same guest or unit. */
  commit(params: {
    eventId: string;
    prizeId: string;
    winners: NewWinner[];
    forfeitWinnerId?: string;
    audits: NewAudit[];
  }): Promise<boolean>;
  history(eventId: string): Promise<DrawHistory>;
  /** False when the winner does not exist or gave the prize up. */
  setClaimed(eventId: string, winnerId: string, claimed: boolean, actor: string): Promise<boolean>;
  winsOf(
    eventId: string,
    guestId: string
  ): Promise<{ id: string; prizeName: LocalizedText; photoId: string | null; claimedAt: string | null }[]>;
}

export interface EligibleGuest {
  id: string;
  name: string;
  department: string | null;
  tableNo: string | null;
}

export interface ActiveWinner {
  id: string;
  prizeId: string;
  slot: number;
  name: string;
  status: "WON" | "FORFEITED";
}
