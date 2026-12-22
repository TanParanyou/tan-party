import type {
  AuditEntry,
  DrawHistory,
  EventSummary,
  Guest,
  GuestImportRow,
  GuestSearchResult,
  LocalizedText,
  Prize,
  PrizePool,
  PublicEvent,
  StaffRole,
  UpdateEventInput
} from "@tan-party/contracts";

export interface EventRecord extends PublicEvent {
  ownerId: string;
  createdAt: Date;
}

export interface GuestRecord extends Guest {
  deviceId: string | null;
}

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
  listByOwner(ownerId: string): Promise<EventSummary[]>;
  update(eventId: string, patch: UpdateEventInput): Promise<void>;
  setLogo(eventId: string, logoId: string | null): Promise<void>;
  /** Replaces the role's PIN; the new row id invalidates tokens issued for the old one. */
  replaceStaffPin(eventId: string, role: StaffRole, pinHash: string, actor: string): Promise<void>;
  findStaffByPin(eventId: string, pinHash: string): Promise<{ id: string; role: StaffRole } | null>;
  listStaff(eventId: string): Promise<{ id: string; role: StaffRole }[]>;
}

export interface GuestRepository {
  importRows(eventId: string, rows: GuestImportRow[]): Promise<void>;
  list(eventId: string): Promise<Guest[]>;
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
  /** False when the prize does not exist or already has winners. */
  deletePrize(eventId: string, prizeId: string): Promise<boolean>;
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
  winsOf(eventId: string, guestId: string): Promise<{ id: string; prizeName: LocalizedText }[]>;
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
