import type { Context } from "hono";
import type { ZodType, ZodTypeDef } from "zod";
import { MAX_PHOTO_BYTES } from "@tan-party/contracts";
import { NotFoundError, ValidationError } from "../domain/errors/domain-error.js";
import { detectPhotoType } from "../application/utils/photo-type.js";
import type { HonoAppEnv } from "./env.js";

export async function readBody<T>(
  c: Context<HonoAppEnv>,
  schema: ZodType<T, ZodTypeDef, unknown>
): Promise<T> {
  const body: unknown = await c.req.json().catch(() => null);
  return schema.parse(body);
}

/** The proxy's word counts only with the shared secret; otherwise use Cloudflare's own header. */
export function clientIp(c: Context<HonoAppEnv>): string {
  const viaProxy =
    Boolean(c.env.PROXY_SECRET) && c.req.header("x-proxy-secret") === c.env.PROXY_SECRET;
  return (
    (viaProxy ? c.req.header("x-client-ip") : undefined) ?? c.req.header("cf-connecting-ip") ?? "local"
  );
}

/** Refuses a huge upload before reading it into memory; callers check the exact size again. */
export async function readUpload(c: Context<HonoAppEnv>, maxBytes: number): Promise<Uint8Array> {
  if (Number(c.req.header("content-length") ?? 0) > maxBytes) {
    throw new ValidationError("ไฟล์ใหญ่เกินกำหนด", "The file is too large", "FILE_TOO_LARGE");
  }
  return new Uint8Array(await c.req.arrayBuffer());
}

export async function readImage(c: Context<HonoAppEnv>): Promise<{ bytes: Uint8Array; type: string }> {
  const bytes = await readUpload(c, MAX_PHOTO_BYTES);
  const type = detectPhotoType(bytes);
  if (!type || bytes.byteLength > MAX_PHOTO_BYTES) {
    throw new ValidationError(
      "ใช้รูป JPG, PNG หรือ WebP ขนาดไม่เกิน 2 MB",
      "Use a JPG, PNG or WebP photo up to 2 MB",
      "INVALID_PHOTO"
    );
  }
  return { bytes, type };
}

export function sendFile(
  c: Context<HonoAppEnv>,
  file: { body: ReadableStream; type: string } | null,
  cache = "private, max-age=600"
): Response {
  if (!file) throw new NotFoundError("ไม่พบไฟล์นี้", "File not found");
  return c.body(file.body, 200, {
    "Content-Type": file.type,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": cache
  });
}
