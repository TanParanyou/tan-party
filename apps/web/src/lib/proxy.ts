import type { NextRequest } from "next/server";

const REQUEST_HEADERS = ["accept", "accept-language", "content-type", "cookie", "origin", "referer"];
const RESPONSE_HEADERS = ["cache-control", "content-type", "location", "retry-after", "x-content-type-options"];

/** Same-origin proxy so session cookies stay first-party on the web domain. */
export async function proxyToApi(request: NextRequest, targetPath: string): Promise<Response> {
  const url = new URL(
    targetPath + request.nextUrl.search,
    process.env.API_ORIGIN ?? "http://127.0.0.1:8790"
  );
  const headers = new Headers();
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Vercel sets x-real-ip itself, so visitors cannot forge it; the secret proves it came from us
  const ip = request.headers.get("x-real-ip");
  if (ip && process.env.PROXY_SECRET) {
    headers.set("x-client-ip", ip);
    headers.set("x-proxy-secret", process.env.PROXY_SECRET);
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const upstream = await fetch(url, {
    method: request.method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    redirect: "manual"
  });

  const responseHeaders = new Headers();
  for (const name of RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
