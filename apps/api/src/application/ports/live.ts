import type {
  BackdropItem,
  BackdropKind,
  Cue,
  CueAction,
  GameResult,
  NewCue,
  SharedSong,
  CreateQuizQuestionInput,
  GameView,
  QuizQuestion,
  Song,
  SongAction,
  Sound,
  SoundKind,
  StageKaraoke,
  Video,
  WallPost,
  WallStatus
} from "@tan-party/contracts";

/** Every method is scoped by eventId, except the shared search cache. */
export interface LiveRepository {
  listSounds(eventId: string): Promise<Sound[]>;
  createSound(eventId: string, sound: { id: string; name: string; kind: SoundKind }): Promise<void>;
  updateSound(eventId: string, soundId: string, patch: { name?: string; kind?: SoundKind }): Promise<boolean>;
  deleteSound(eventId: string, soundId: string): Promise<boolean>;

  listBackdrops(eventId: string): Promise<BackdropItem[]>;
  createBackdrop(
    eventId: string,
    item: { id: string; name: string; kind: BackdropKind; mime: string | null; videoId: string | null }
  ): Promise<void>;
  updateBackdrop(eventId: string, backdropId: string, name: string): Promise<boolean>;
  deleteBackdrop(eventId: string, backdropId: string): Promise<{ kind: BackdropKind } | null>;

  listSongs(eventId: string, guestId: string | null): Promise<Song[]>;
  /** Null when the song does not exist. */
  findSong(eventId: string, songId: string): Promise<SharedSong | null>;
  addSong(
    eventId: string,
    song: { guestId: string | null; videoId: string; title: string; singer: string; duet: boolean; status: "PENDING" | "QUEUED" }
  ): Promise<string>;
  updateSong(eventId: string, songId: string, action: SongAction): Promise<boolean>;
  bulkUpdateSongs(eventId: string, ids: string[], action: "APPROVE" | "REJECT"): Promise<string[]>;
  toggleSongVote(eventId: string, songId: string, guestId: string): Promise<boolean>;
  stageQueue(eventId: string): Promise<StageKaraoke>;
  cachedSearch(query: string, newerThan: Date): Promise<Video[] | null>;
  cacheSearch(query: string, results: Video[]): Promise<void>;

  listWall(eventId: string, approvedOnly: boolean): Promise<WallPost[]>;
  findWallPost(eventId: string, postId: string): Promise<(WallPost & { guestId: string }) | null>;
  /** Every photo shown on the wall, oldest first, for the album after the party. */
  listWallPhotos(eventId: string): Promise<{ photoId: string; name: string }[]>;
  addWallPost(
    eventId: string,
    post: { guestId: string; name: string; text: string; photoId: string | null; status: WallStatus }
  ): Promise<WallPost>;
  reviewWallPost(eventId: string, postId: string, status: WallStatus): Promise<boolean>;
  bulkReviewWall(
    eventId: string,
    ids: string[],
    status: "APPROVED" | "HIDDEN"
  ): Promise<(WallPost & { guestId: string })[]>;
  /** Returns the removed post so its photo can go too; writes the audit entry. */
  deleteWallPost(eventId: string, postId: string, actor: string): Promise<{ photoId: string | null } | null>;
  findWallPhoto(eventId: string, photoId: string): Promise<{ guestId: string; status: WallStatus } | null>;

  listQuestions(eventId: string): Promise<QuizQuestion[]>;
  createQuestion(eventId: string, question: CreateQuizQuestionInput): Promise<string>;
  updateQuestion(eventId: string, questionId: string, question: CreateQuizQuestionInput): Promise<boolean>;
  importQuestions(eventId: string, questions: CreateQuizQuestionInput[]): Promise<number>;
  deleteQuestion(eventId: string, questionId: string): Promise<boolean>;
  saveResult(eventId: string, result: GameView): Promise<void>;
  listResults(eventId: string): Promise<GameResult[]>;

  listCues(eventId: string): Promise<Cue[]>;
  /** Appends; false when the run of show would grow past its limit. */
  addCues(eventId: string, cues: NewCue[]): Promise<boolean>;
  updateCue(eventId: string, cueId: string, patch: { title?: string; action?: CueAction }): Promise<boolean>;
  deleteCue(eventId: string, cueId: string): Promise<boolean>;
  /** Ids of other events, or unknown ones, are ignored. */
  orderCues(eventId: string, ids: string[]): Promise<void>;
}

export interface YouTubePort {
  /** Null when the video does not exist or may not be embedded. */
  lookup(videoId: string): Promise<Video | null>;
  /** Null when search is unavailable: no API key, or the quota is spent. */
  search(query: string): Promise<Video[] | null>;
}
