import type { FileStoragePort } from "../../application/ports/contest.js";

export function createFileStorage(bucket: R2Bucket, folder: string): FileStoragePort {
  const key = (eventId: string, id: string) => `events/${eventId}/${folder}/${id}`;
  return {
    put: async (eventId, id, bytes, type) => {
      await bucket.put(key(eventId, id), bytes, { httpMetadata: { contentType: type } });
    },
    get: async (eventId, id) => {
      const object = await bucket.get(key(eventId, id));
      return object
        ? { body: object.body, type: object.httpMetadata?.contentType ?? "application/octet-stream" }
        : null;
    },
    remove: (eventId, id) => bucket.delete(key(eventId, id)),
    copy: async (fromEvent, fromId, toEvent, toId) => {
      const object = await bucket.get(key(fromEvent, fromId));
      if (object) await bucket.put(key(toEvent, toId), await object.arrayBuffer(), { httpMetadata: object.httpMetadata });
    },
    removeEvent: async (eventId) => {
      let page: R2Objects;
      do {
        page = await bucket.list({ prefix: `events/${eventId}/` });
        if (page.objects.length > 0) await bucket.delete(page.objects.map((object) => object.key));
      } while (page.truncated);
    }
  };
}
