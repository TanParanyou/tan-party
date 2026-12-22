import { z } from "zod";

/** RFC 9457 problem details. */
export const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string(),
  code: z.string(),
  traceId: z.string(),
  errors: z.array(z.object({ field: z.string(), message: z.string() })).optional()
});
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;
