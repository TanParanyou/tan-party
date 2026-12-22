export const livePath = (eventId: string) => `/v1/events/${eventId}/live`;
export const soundUrl = (eventId: string, soundId: string) =>
  `/api${livePath(eventId)}/sounds/${soundId}/file`;
export const wallPhotoUrl = (eventId: string, photoId: string) =>
  `/api${livePath(eventId)}/wall/photos/${photoId}`;
export const logoUrl = (code: string, logoId: string) => `/api/v1/join/${code}/logo?v=${logoId}`;
