import type { BackdropMediaType } from "@tan-party/contracts";
import { detectPhotoType } from "./photo-type.js";

/** Reads the real media type from the file's leading bytes. */
export function detectBackdropType(
  bytes: Uint8Array
): { kind: "IMAGE" | "VIDEO"; mime: BackdropMediaType } | null {
  const image = detectPhotoType(bytes);
  if (image) return { kind: "IMAGE", mime: image };
  if (bytes.length < 12) return null;
  const ftyp = String.fromCharCode(...bytes.subarray(4, 8));
  if (ftyp === "ftyp") return { kind: "VIDEO", mime: "video/mp4" };
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { kind: "VIDEO", mime: "video/webm" };
  }
  return null;
}
