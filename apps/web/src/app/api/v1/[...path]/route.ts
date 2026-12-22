import type { NextRequest } from "next/server";
import { proxyToApi } from "@/lib/proxy";

export const runtime = "edge";
export const preferredRegion = ["sin1"];

async function handler(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path } = await context.params;
  return proxyToApi(request, `/v1/${path.map(encodeURIComponent).join("/")}`);
}

export { handler as DELETE, handler as GET, handler as PATCH, handler as POST, handler as PUT };
