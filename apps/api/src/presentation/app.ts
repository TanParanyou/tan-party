import { Hono } from "hono";
import type { YouTubePort } from "../application/ports/live.js";
import type { EventRoomPort } from "../application/ports/event-room.port.js";
import { NotFoundError } from "../domain/errors/domain-error.js";
import { createContainer } from "./container.js";
import type { HonoAppEnv } from "./env.js";
import { clientIp } from "./http.js";
import { handleApiError, resolveRequestLocale } from "./middleware/error-handler.js";
import { contestRoutes } from "./routes/contest.routes.js";
import { liveRoutes } from "./routes/live.routes.js";
import { eventsRoutes } from "./routes/events.routes.js";
import { publicRoutes } from "./routes/public.routes.js";

export function createApp(options?: { room?: EventRoomPort; youtube?: YouTubePort }) {
  const app = new Hono<HonoAppEnv>();

  app.use("*", async (c, next) => {
    c.set("traceId", crypto.randomUUID());
    c.set("locale", resolveRequestLocale(c));
    c.set("container", createContainer(c.env, options?.room, options?.youtube));
    await next();
  });
  app.onError(handleApiError);
  app.notFound((c) =>
    handleApiError(new NotFoundError("ไม่พบปลายทางนี้", "Route not found"), c)
  );

  app.get("/health", (c) => c.json({ status: "ok", service: "tan-party-api" }));
  app.all("/api/auth/*", (c) => {
    // Better Auth rate-limits sign-in per address; give it the verified one
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-client-ip", clientIp(c));
    return c.get("container").auth.handler(new Request(c.req.raw, { headers }));
  });
  app.route("/v1/join", publicRoutes);
  app.route("/v1/events/:eventId/contest", contestRoutes);
  app.route("/v1/events/:eventId/live", liveRoutes);
  app.route("/v1/events", eventsRoutes);
  return app;
}
