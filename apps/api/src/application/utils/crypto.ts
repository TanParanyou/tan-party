import type { ZodType, ZodTypeDef } from "zod";

const encoder = new TextEncoder();

/** Uniform integer in [0, n) without modulo bias. */
export function randomInt(n: number): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  const buffer = new Uint32Array(1);
  let value: number;
  do {
    value = crypto.getRandomValues(buffer)[0] ?? 0;
  } while (value >= limit);
  return value % n;
}

// No 0/O, 1/I/L: codes get read off a projector and typed by hand
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const createEventCode = () =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
export const createPin = () => String(randomInt(1_000_000)).padStart(6, "0");

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify"
  ]);

export async function hmac(secret: string, value: string): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(value));
  return toBase64Url(new Uint8Array(signature));
}

export async function signToken(secret: string, payload: object, ttlSeconds: number): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = toBase64Url(encoder.encode(JSON.stringify({ ...payload, exp })));
  return `${body}.${await hmac(secret, body)}`;
}

/** Returns null for anything forged, expired or not matching the schema. */
export async function verifyToken<T>(
  secret: string,
  token: string | undefined,
  schema: ZodType<T, ZodTypeDef, unknown>
): Promise<T | null> {
  const [body, signature] = token?.split(".") ?? [];
  if (!body || !signature) return null;
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      fromBase64Url(signature),
      encoder.encode(body)
    );
    if (!valid) return null;
    const payload: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
    const expired =
      typeof payload !== "object" ||
      payload === null ||
      !("exp" in payload) ||
      Number(payload.exp) < Date.now() / 1000;
    const parsed = schema.safeParse(payload);
    return !expired && parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
