import { describe, expect, it } from "vitest";
import { InMemoryRateLimiter, type RatePolicy } from "./token-bucket";
import { clientIp } from "./index";

const policy: RatePolicy = { name: "quotes", capacity: 3, perMs: 60_000 };

describe("token bucket", () => {
  it("allows a burst up to capacity, then refuses with a retry time, then refills evenly", async () => {
    let now = 0;
    const limiter = new InMemoryRateLimiter(() => now);
    const take = () => limiter.take(policy, "1.2.3.4");

    expect((await Promise.all([take(), take(), take()])).every((d) => d.allowed)).toBe(true);
    expect(await take()).toEqual({ allowed: false, retryAfterSec: 20 }); // one token per 20 s

    now = 20_000;
    expect(await take()).toEqual({ allowed: true, retryAfterSec: 0 });
    expect((await take()).allowed).toBe(false);
  });

  it("keeps separate buckets per client and per policy", async () => {
    const limiter = new InMemoryRateLimiter(() => 0);
    for (let i = 0; i < 3; i++) await limiter.take(policy, "a");
    expect((await limiter.take(policy, "a")).allowed).toBe(false);
    expect((await limiter.take(policy, "b")).allowed).toBe(true);
    expect((await limiter.take({ ...policy, name: "orders" }, "a")).allowed).toBe(true);
  });

  it("reads the client IP from the first X-Forwarded-For entry", () => {
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": "41.210.1.2, 10.0.0.1" } }))).toBe("41.210.1.2");
    expect(clientIp(new Request("http://x", { headers: { "x-real-ip": "41.210.1.3" } }))).toBe("41.210.1.3");
    expect(clientIp(new Request("http://x"))).toBe("unknown");
  });
});
