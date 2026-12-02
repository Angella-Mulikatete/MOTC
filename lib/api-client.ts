import type { z } from "zod";

export class ApiError extends Error {
  constructor(
    /** HTTP status, or 0 when the request never reached the server. */
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const OFFLINE_MESSAGE = "We couldn't reach MOTC. Check your internet connection and try again.";

/** For error responses without our JSON body (e.g. the host's own 502 page). */
export function fallbackMessage(status: number) {
  if (status === 429) return "Too many requests. Please wait a moment and try again.";
  if (status >= 500) return "MOTC is having trouble right now. Please try again in a moment.";
  return "Something went wrong. Please try again.";
}

/** fetch + JSON + schema validation; non-2xx responses become ApiError with the server's message. */
export async function apiRequest<T extends z.ZodType>(
  url: string,
  schema: T,
  init?: RequestInit & { json?: unknown },
): Promise<z.infer<T>> {
  const { json, headers, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: { ...(json !== undefined && { "Content-Type": "application/json" }), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error; // cancelled on purpose, not a failure to show
    throw new ApiError(0, OFFLINE_MESSAGE);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, typeof body?.error === "string" ? body.error : fallbackMessage(res.status));
  return schema.parse(body);
}
