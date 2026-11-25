import { vi } from "vitest";

export interface RecordedRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

/** Stubs global fetch with a router `(method, url) => [status, json]`, recording every request. */
export function stubFetch(route: (method: string, url: string) => [number, unknown]) {
  const requests: RecordedRequest[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      requests.push({
        method,
        url,
        headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>)),
        body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
      });
      const [status, json] = route(method, url);
      return new Response(json === undefined ? null : JSON.stringify(json), { status });
    }),
  );
  return requests;
}
