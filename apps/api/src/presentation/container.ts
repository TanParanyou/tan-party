import type { EventRoomPort } from "../application/ports/event-room.port.js";
import { CloneEventUseCase } from "../application/use-cases/clone-event.use-case.js";
import { RunCueUseCase } from "../application/use-cases/run-cue.use-case.js";
import { JoinEventUseCase } from "../application/use-cases/join-event.use-case.js";
import { RevealVoteUseCase } from "../application/use-cases/reveal-vote.use-case.js";
import { SubmitEntryUseCase } from "../application/use-cases/submit-entry.use-case.js";
import { RunDrawUseCase } from "../application/use-cases/run-draw.use-case.js";
import { createBetterAuth } from "../infrastructure/auth/better-auth.js";
import { createDb } from "../infrastructure/db/client.js";
import { createEventRoomAdapter } from "../infrastructure/realtime/event-room.adapter.js";
import { createContestRepository } from "../infrastructure/repositories/contest.repository.js";
import { createDrawRepository } from "../infrastructure/repositories/draw.repository.js";
import { createEventRepository } from "../infrastructure/repositories/event.repository.js";
import { createEventSetupRepository } from "../infrastructure/repositories/event-setup.repository.js";
import { createGuestRepository } from "../infrastructure/repositories/guest.repository.js";
import { createYouTube } from "../infrastructure/youtube.js";
import { createLiveRepository } from "../infrastructure/repositories/live.repository.js";
import type { YouTubePort } from "../application/ports/live.js";
import { createFileStorage } from "../infrastructure/storage/photo.storage.js";
import type { ApiBindings } from "./env.js";

export type AppContainer = ReturnType<typeof createContainer>;

export function createContainer(
  env: ApiBindings,
  room: EventRoomPort = createEventRoomAdapter(env.EVENT_ROOMS),
  youtube: YouTubePort = createYouTube(env.YOUTUBE_API_KEY)
) {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not configured");

  const db = createDb(env.DB);
  const guests = createGuestRepository(db);
  const draws = createDrawRepository(db);
  const contest = createContestRepository(db);
  const live = createLiveRepository(db);
  const photos = createFileStorage(env.PHOTOS, "costumes");
  const soundFiles = createFileStorage(env.PHOTOS, "sounds");
  const backdropFiles = createFileStorage(env.PHOTOS, "backdrops");
  const logoFiles = createFileStorage(env.PHOTOS, "logo");
  const prizeFiles = createFileStorage(env.PHOTOS, "prizes");
  const revealVote = new RevealVoteUseCase(contest, room);
  return {
    secret,
    room,
    events: createEventRepository(db),
    guests,
    draws,
    contest,
    photos,
    soundFiles,
    backdropFiles,
    prizeFiles,
    wallFiles: createFileStorage(env.PHOTOS, "wall"),
    logoFiles,
    live,
    youtube,
    submitEntry: new SubmitEntryUseCase(contest, photos, room),
    revealVote,
    runCue: new RunCueUseCase(live, draws, revealVote, room),
    cloneEvent: new CloneEventUseCase(createEventSetupRepository(db), room, {
      logos: logoFiles,
      sounds: soundFiles,
      prizes: prizeFiles,
      backdrops: backdropFiles
    }),
    joinEvent: new JoinEventUseCase(guests, room),
    runDraw: new RunDrawUseCase(draws, room),
    auth: createBetterAuth({
      db,
      baseUrl: env.BETTER_AUTH_URL,
      secret,
      trustedOrigins: env.TRUSTED_ORIGINS?.split(",").filter(Boolean) ?? []
    })
  };
}
