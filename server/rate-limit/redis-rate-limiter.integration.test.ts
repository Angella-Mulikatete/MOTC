import { afterAll, describe, expect, it } from "vitest";
import { createRedis } from "@/server/lib/redis";
import { RedisRateLimiter } from "./token-bucket";

const url = process.env.TEST_REDIS_URL;

// Runs only when a test Redis is configured (TEST_REDIS_URL in .env.test.local).
describe.skipIf(!url)("RedisRateLimiter", () => {
  const redis = url ? createRedis(url) : undefined;
  afterAll(() => redis?.quit());

  it("enforces the bucket atomically across concurrent requests", async () => {
    const limiter = new RedisRateLimiter(redis!);
    const policy = { name: `test-${crypto.randomUUID()}`, capacity: 5, perMs: 60_000 };

    const decisions = await Promise.all(Array.from({ length: 8 }, () => limiter.take(policy, "41.210.1.2")));
    expect(decisions.filter((d) => d.allowed)).toHaveLength(5);
    expect(decisions.find((d) => !d.allowed)?.retryAfterSec).toBeGreaterThanOrEqual(11); // ~12 s per token
    expect(await redis!.pttl(`rl:${policy.name}:41.210.1.2`)).toBeGreaterThan(0);
  });
});
