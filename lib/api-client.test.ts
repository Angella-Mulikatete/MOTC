import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, apiRequest, fallbackMessage, OFFLINE_MESSAGE } from "./api-client";

const schema = z.object({ ok: z.boolean() });

afterEach(() => vi.unstubAllGlobals());

const stubFetch = (impl: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(impl));

describe("apiRequest", () => {
  it("returns the parsed body on success", async () => {
    stubFetch(async () => Response.json({ ok: true }));
    await expect(apiRequest("/x", schema)).resolves.toEqual({ ok: true });
  });

  it("passes the server's message through", async () => {
    stubFetch(async () => Response.json({ error: "The minimum trade is 5,000 UGX." }, { status: 422 }));
    await expect(apiRequest("/x", schema)).rejects.toMatchObject({ status: 422, message: "The minimum trade is 5,000 UGX." });
  });

  it("explains a lost connection instead of 'Failed to fetch'", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    const error = await apiRequest("/x", schema).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, message: OFFLINE_MESSAGE });
  });

  it("lets a deliberate abort through unchanged", async () => {
    stubFetch(async () => {
      throw new DOMException("aborted", "AbortError");
    });
    await expect(apiRequest("/x", schema)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("explains an error page that isn't our JSON (e.g. the host's 502)", async () => {
    stubFetch(async () => new Response("<html>Bad Gateway</html>", { status: 502 }));
    await expect(apiRequest("/x", schema)).rejects.toMatchObject({ status: 502, message: fallbackMessage(502) });
  });
});

describe("fallbackMessage", () => {
  it("is specific for rate limits and server trouble", () => {
    expect(fallbackMessage(429)).toMatch(/too many requests/i);
    expect(fallbackMessage(503)).toMatch(/having trouble/i);
    expect(fallbackMessage(404)).toMatch(/something went wrong/i);
  });
});
