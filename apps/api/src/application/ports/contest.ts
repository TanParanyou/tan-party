import type {
  CastVoteInput,
  ContestEntry,
  CreateCategoryInput,
  EntryStatus,
  MyContest,
  UpdateCategoryInput,
  VoteCategory
} from "@tan-party/contracts";

export interface ScoredEntry extends ContestEntry {
  votes: number;
}

/** Every method is scoped by eventId. */
export interface ContestRepository {
  listCategories(eventId: string): Promise<VoteCategory[]>;
  findCategory(eventId: string, categoryId: string): Promise<VoteCategory | null>;
  createCategory(eventId: string, input: CreateCategoryInput): Promise<string>;
  /** False when missing, or when reopening a category whose results were already announced. */
  updateCategory(
    eventId: string,
    categoryId: string,
    patch: Omit<UpdateCategoryInput, "showOnStage">
  ): Promise<boolean>;
  /** False when missing or already voted on. */
  deleteCategory(eventId: string, categoryId: string): Promise<boolean>;
  /** False when another tap already advanced it. */
  advanceReveal(eventId: string, categoryId: string, step: number): Promise<boolean>;

  listEntries(eventId: string, status?: EntryStatus): Promise<ContestEntry[]>;
  findEntryByGuest(eventId: string, guestId: string): Promise<ContestEntry | null>;
  findEntryByPhoto(
    eventId: string,
    photoId: string
  ): Promise<(ContestEntry & { guestId: string | null }) | null>;
  /** False when the guest's entry was approved in the meantime. */
  saveEntry(
    eventId: string,
    entry: { guestId: string | null; name: string; photoId: string; status: EntryStatus }
  ): Promise<boolean>;
  reviewEntry(eventId: string, entryId: string, status: EntryStatus): Promise<boolean>;
  updateEntry(
    eventId: string,
    entryId: string,
    patch: { status?: EntryStatus; name?: string }
  ): Promise<boolean>;
  deleteEntry(eventId: string, entryId: string): Promise<{ photoId: string } | "NOT_FOUND" | "IN_USE">;
  bulkReviewEntries(eventId: string, ids: string[], status: "APPROVED" | "REJECTED"): Promise<number>;

  /** False when voting is closed, the entry is not approved, or the guest's quota is used up. */
  castVote(eventId: string, guestId: string, input: CastVoteInput): Promise<boolean>;
  votesOf(eventId: string, guestId: string): Promise<MyContest["votes"]>;
  scores(eventId: string, categoryId: string): Promise<ScoredEntry[]>;
  countVoters(eventId: string, categoryId: string): Promise<number>;
}

export interface FileStoragePort {
  put(eventId: string, photoId: string, bytes: Uint8Array, type: string): Promise<void>;
  get(eventId: string, photoId: string): Promise<{ body: ReadableStream; type: string } | null>;
  remove(eventId: string, photoId: string): Promise<void>;
  copy(fromEvent: string, fromId: string, toEvent: string, toId: string): Promise<void>;
  /** Deletes every file of the event, in every folder. */
  removeEvent(eventId: string): Promise<void>;
}
