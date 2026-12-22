import type { NextRequest } from "next/server";
import { proxyToApi } from "@/lib/proxy";

export const runtime = "edge";
export const preferredRegion = ["sin1"];

async function handler(
  request: NextRequest,
  context: { params: Promise<{ all: string[] }> }
): Promise<Response> {
  const { all } = await context.params;
  return proxyToApi(request, `/api/auth/${all.map(encodeURIComponent).join("/")}`);
}

export { handler as DELETE, handler as GET, handler as PATCH, handler as POST, handler as PUT };
