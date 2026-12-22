import type { Context } from "hono";
import type { ZodType, ZodTypeDef } from "zod";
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
