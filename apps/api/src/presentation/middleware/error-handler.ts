import type { Context } from "hono";
import { ZodError } from "zod";
import type { ProblemDetails, SupportedLocale } from "@tan-party/contracts";
import { DomainError } from "../../domain/errors/domain-error.js";
import type { HonoAppEnv } from "../env.js";

export function resolveRequestLocale(c: Context<HonoAppEnv>): SupportedLocale {
  const header = c.req.header("accept-language")?.toLowerCase() ?? "";
  return header.startsWith("en") ? "en" : "th";
}

export function handleApiError(err: unknown, c: Context<HonoAppEnv>): Response {
  const traceId = c.get("traceId") ?? crypto.randomUUID();
  const locale = c.get("locale") ?? resolveRequestLocale(c);

  if (err instanceof DomainError) {
    const body: ProblemDetails = {
      type: `https://tan-party.app/errors/${err.code.toLowerCase()}`,
      title: err.name,
      status: err.status,
      detail: err.localized(locale),
      code: err.code,
      traceId
    };
    return c.json(body, err.status, {
      "Content-Type": "application/problem+json"
    });
  }

  if (err instanceof ZodError) {
    const body: ProblemDetails = {
      type: "https://tan-party.app/errors/validation_error",
      title: "ValidationError",
      status: 400,
      detail:
        locale === "th"
          ? "ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง"
          : "Request validation failed",
      code: "VALIDATION_ERROR",
      traceId,
      errors: err.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message
      }))
    };
    return c.json(body, 400, {
      "Content-Type": "application/problem+json"
    });
  }

  console.error(JSON.stringify({ traceId, error: err instanceof Error ? err.message : "unknown" }));
  const body: ProblemDetails = {
    type: "https://tan-party.app/errors/internal_error",
    title: "InternalServerError",
    status: 500,
    detail:
      locale === "th"
        ? "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง"
        : "An unexpected internal error occurred",
    code: "INTERNAL_ERROR",
    traceId
  };
  return c.json(body, 500, {
    "Content-Type": "application/problem+json"
  });
}
