import type { z } from "zod";

const HTTP_ERROR = Symbol.for("motc.http-error");

export class HttpError extends Error {
  readonly [HTTP_ERROR] = true;

  constructor(
    readonly status: number,
    message: string,
    /** Extra response headers, e.g. Retry-After on 429. */
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

/**
 * Use this, not `instanceof HttpError`. The production build bundles pages and API routes
 * separately, each with its own copy of this class, while services are shared between them
 * through `singleton()`. An error thrown by one copy then fails `instanceof` against the other.
 */
export const isHttpError = (error: unknown): error is HttpError =>
  typeof error === "object" && error !== null && (error as Record<symbol, unknown>)[HTTP_ERROR] === true;

export const jsonError =(status: number, error: string, headers?: Record<string, string>) => Response.json({ error }, { status, headers });

/** Parses and validates a JSON body, throwing a 400 HttpError on bad input. */
export async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const body = await request.json().catch(() => undefined);
  const result = schema.safeParse(body);
  if (!result.success) throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid request");
  return result.data;
}

/** Wraps a handler so HttpErrors become JSON responses and anything else a 500. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (error) {
      if (isHttpError(error)) return jsonError(error.status, error.message, error.headers);
      console.error(error);
      return jsonError(500, "Something went wrong. Please try again.");
    }
  };
}
