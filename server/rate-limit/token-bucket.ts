import type { Redis } from "ioredis";

/** `capacity` requests at once, refilled evenly over `perMs` (e.g. 30 per minute). */
export interface RatePolicy {
  name: string;
  capacity: number;
  perMs: number;
}

export interface RateDecision {
  allowed: boolean;
  /** Seconds until one request is allowed again (0 when allowed). */
  retryAfterSec: number;
}

/** Token-bucket limiter port: one bucket per (policy, key). */
export interface RateLimiter {
  take(policy: RatePolicy, key: string): Promise<RateDecision>;
}

interface Bucket {
  tokens: number;
  at: number;
}

/** The bucket arithmetic, shared by the in-memory limiter and mirrored by the Redis script. */
export function takeToken(bucket: Bucket | undefined, policy: RatePolicy, now: number): { bucket: Bucket; decision: RateDecision } {
  const rate = policy.capacity / policy.perMs;
  const tokens = Math.min(policy.capacity, (bucket?.tokens ?? policy.capacity) + (now - (bucket?.at ?? now)) * rate);
  if (tokens >= 1) return { bucket: { tokens: tokens - 1, at: now }, decision: { allowed: true, retryAfterSec: 0 } };
  return { bucket: { tokens, at: now }, decision: { allowed: false, retryAfterSec: Math.ceil((1 - tokens) / rate / 1000) } };
}

/** Single-process buckets (no Redis: tests, quick dev). */
export class InMemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly now: () => number = Date.now) {}

  async take(policy: RatePolicy, key: string) {
    const id = `${policy.name}:${key}`;
    const { bucket, decision } = takeToken(this.buckets.get(id), policy, this.now());
    this.buckets.set(id, bucket);
    return decision;
  }
}

// Same arithmetic as takeToken, atomically in Redis. Returns { allowed (0/1), retry ms }.
const SCRIPT = `
local capacity = tonumber(ARGV[1])
local rate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local data = redis.call('HMGET', KEYS[1], 'tokens', 'at')
local tokens = tonumber(data[1]) or capacity
local at = tonumber(data[2]) or now
tokens = math.min(capacity, tokens + (now - at) * rate)
local allowed = 0
local retry = 0
if tokens >= 1 then
  tokens = tokens - 1
  allowed = 1
else
  retry = math.ceil((1 - tokens) / rate)
end
redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'at', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity / rate))
return { allowed, retry }
`;

/** Shared across every app instance, so a client can't spread requests over servers. */
export class RedisRateLimiter implements RateLimiter {
  constructor(private readonly redis: Redis) {}

  async take(policy: RatePolicy, key: string) {
    const rate = policy.capacity / policy.perMs;
    const [allowed, retryMs] = (await this.redis.eval(SCRIPT, 1, `rl:${policy.name}:${key}`, policy.capacity, rate, Date.now())) as [number, number];
    return { allowed: allowed === 1, retryAfterSec: Math.ceil(retryMs / 1000) };
  }
}
