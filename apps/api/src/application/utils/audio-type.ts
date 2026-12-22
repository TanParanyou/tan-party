import type { AudioType } from "@tan-party/contracts";

/** Trusts the bytes, not the Content-Type header. */
export function detectAudioType(bytes: Uint8Array): AudioType | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length < 12) return null;
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "audio/wav";
  if (ascii(0, 3) === "ID3") return "audio/mpeg";
  // A bare MPEG frame starts with eleven set bits
  return bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0 ? "audio/mpeg" : null;
}
