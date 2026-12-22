import type { PhotoStoragePort } from "../../application/ports/contest.js";

export function createPhotoStorage(bucket: R2Bucket): PhotoStoragePort {
  const key = (eventId: string, photoId: string) => `events/${eventId}/costumes/${photoId}`;
  return {
    put: async (eventId, photoId, bytes, type) => {
      await bucket.put(key(eventId, photoId), bytes, { httpMetadata: { contentType: type } });
    },
    get: async (eventId, photoId) => {
      const object = await bucket.get(key(eventId, photoId));
      return object
        ? { body: object.body, type: object.httpMetadata?.contentType ?? "application/octet-stream" }
        : null;
    },
    remove: (eventId, photoId) => bucket.delete(key(eventId, photoId))
  };
}
