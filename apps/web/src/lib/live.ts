import { compareSongs, type SharedSong, type Song, type WallPost } from "@tan-party/contracts";


export const livePath = (eventId: string) => `/v1/events/${eventId}/live`;
export const soundUrl = (eventId: string, soundId: string) =>
  `/api${livePath(eventId)}/sounds/${soundId}/file`;
export const backdropFileUrl = (eventId: string, backdropId: string) =>
  `/api${livePath(eventId)}/backdrops/${backdropId}/file`;
export const wallPhotoUrl = (eventId: string, photoId: string) =>
  `/api${livePath(eventId)}/wall/photos/${photoId}`;
export const logoUrl = (code: string, logoId: string) => `/api/v1/join/${code}/logo?v=${logoId}`;
export const prizePhotoUrl = (eventId: string, photoId: string) =>
  `/api/v1/events/${eventId}/prize-photos/${photoId}`;

/** Puts one changed post into the list a phone already has: newest first, edits in place. */
export const mergePost = (posts: WallPost[], post: WallPost): WallPost[] =>
  posts.some((one) => one.id === post.id)
    ? posts.map((one) => (one.id === post.id ? post : one))
    : [post, ...posts];

/** Same for the queue. What is personal (my vote, my request) stays as this phone knows it. */
export function mergeSong(songs: Song[], song: SharedSong): Song[] {
  const known = songs.find((one) => one.id === song.id);
  const next = { ...song, voted: known?.voted ?? false, mine: known?.mine ?? false };
  const isPlaying = (one: Song) => Number(one.status === "PLAYING");
  return [...songs.filter((one) => one.id !== song.id), next].sort(
    (a, b) => isPlaying(b) - isPlaying(a) || compareSongs(a, b)
  );
}
