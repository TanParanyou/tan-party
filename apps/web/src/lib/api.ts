"use client";

import { useMutation, useQuery, useQueryClient, type Query } from "@tanstack/react-query";
import { problemDetailsSchema } from "@tan-party/contracts";
import type { ZodType, ZodTypeDef } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    /** Already in the visitor's language, or empty when the server sent nothing readable. */
    detail = ""
  ) {
    super(detail);
  }
}

export async function api(method: string, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      "Accept-Language": document.documentElement.lang,
      ...(body === undefined
        ? {}
        : { "Content-Type": body instanceof Blob ? body.type : "application/json" })
    },
    ...(body === undefined ? {} : { body: body instanceof Blob ? body : JSON.stringify(body) })
  });
  const json: unknown = await response.json().catch(() => null);
  if (response.ok) return json;
  const problem = problemDetailsSchema.safeParse(json);
  throw problem.success
    ? new ApiError(response.status, problem.data.code, problem.data.detail)
    : new ApiError(response.status, "HTTP_ERROR");
}

/** The path is the cache key, so actions invalidate by path. */
export function useApi<T>(
  path: string,
  schema: ZodType<T, ZodTypeDef, unknown>,
  options: { enabled?: boolean; refetchInterval?: number | ((query: Query<T>) => number | false) } = {}
) {
  return useQuery({
    queryKey: [path],
    queryFn: async () => schema.parse(await api("GET", path)),
    ...options,
    // Being refused will not change by asking again
    retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status < 500)
  });
}

/** Refreshes even after an error: the server may have committed before the response was lost. */
export function useAction<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
  refreshPaths: string[] = []
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all(refreshPaths.map((path) => queryClient.invalidateQueries({ queryKey: [path] })))
  });
}
