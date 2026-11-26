import { env } from "@/server/env";
import { HttpError } from "@/server/lib/http";
import { createRedis } from "@/server/lib/redis";
import { singleton } from "@/server/lib/singleton";
import { providerConfig } from "@/server/providers";
import { InMemoryRateLimiter, RedisRateLimiter, type RateLimiter, type RatePolicy } from "./token-bucket";

const MINUTE = 60_000;

export const RATE_POLICIES = {
  quotes: (): RatePolicy => ({ name: "quotes", capacity: providerConfig().RATE_LIMIT_QUOTES_PER_MIN, perMs: MINUTE }),
  orders: (): RatePolicy => ({ name: "orders", capacity: providerConfig().RATE_LIMIT_ORDERS_PER_MIN, perMs: MINUTE }),
};

const limiter = (): RateLimiter =>
  singleton("rate-limiter", () => {
    const url = env().REDIS_URL;
    return url ? new RedisRateLimiter(createRedis(url)) : new InMemoryRateLimiter();
  });

/**
 * The client's IP. Only meaningful behind a proxy that sets X-Forwarded-For (Vercel, nginx);
 * exposed directly, a client could pick its own header value.
 */
export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

/** Throws 429 with Retry-After when this client has used up its bucket. */
export async function enforceRateLimit(request: Request, policy: keyof typeof RATE_POLICIES) {
  const { allowed, retryAfterSec } = await limiter().take(RATE_POLICIES[policy](), clientIp(request));
  if (!allowed) {
    throw new HttpError(429, "Too many requests. Please wait a moment and try again.", { "Retry-After": String(retryAfterSec) });
  }
}
