import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const request = (path: string, auth?: string) =>
  new NextRequest(`https://motc.example${path}`, { headers: auth ? { authorization: auth } : {} });
const basic = (user: string, password: string) => `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;
const passedThrough = (res: Response) => res.headers.get("x-middleware-next") === "1";

afterEach(() => vi.unstubAllEnvs());

describe("site password proxy", () => {
  it("lets everything through when SITE_PASSWORD is unset", () => {
    vi.stubEnv("SITE_PASSWORD", "");
    expect(passedThrough(proxy(request("/")))).toBe(true);
  });

  it("asks for a password, then accepts the right one with any username", () => {
    vi.stubEnv("SITE_PASSWORD", "s3cret:with-colon");
    const denied = proxy(request("/api/orders"));
    expect(denied.status).toBe(401);
    expect(denied.headers.get("www-authenticate")).toMatch(/^Basic realm=/);

    expect(proxy(request("/", basic("anyone", "wrong"))).status).toBe(401);
    expect(proxy(request("/", "Bearer s3cret:with-colon")).status).toBe(401);
    expect(passedThrough(proxy(request("/", basic("anyone", "s3cret:with-colon"))))).toBe(true);
  });

  it("keeps provider callbacks and the health check open", () => {
    vi.stubEnv("SITE_PASSWORD", "s3cret");
    expect(passedThrough(proxy(request("/api/callbacks/mtn?token=x")))).toBe(true);
    expect(passedThrough(proxy(request("/api/callbacks/blink")))).toBe(true);
    expect(passedThrough(proxy(request("/api/health")))).toBe(true);
    expect(proxy(request("/api/healthz")).status).toBe(401);
    expect(proxy(request("/admin")).status).toBe(401);
  });
});
