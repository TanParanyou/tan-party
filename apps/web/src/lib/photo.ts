import type { ContestEntry } from "@tan-party/contracts";

const MAX_SIDE = 960;

export const photoUrl = (eventId: string, entry: Pick<ContestEntry, "photoId">): string =>
  `/api/v1/events/${eventId}/contest/photos/${entry.photoId}`;

/** Shrinks a camera photo to about 150 KB: 500 phones load these over one venue network. */
export async function compressPhoto(file: File, type: "image/jpeg" | "image/png" = "image/jpeg"): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("empty canvas"))), type, 0.82)
  );
}
