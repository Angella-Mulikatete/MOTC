import { Redis } from "ioredis";

/**
 * BullMQ requires `maxRetriesPerRequest: null` (blocking commands must not time out).
 * Pub/sub subscribers need their own connection, so callers create one per role.
 */
export const createRedis = (url: string) => new Redis(url, { maxRetriesPerRequest: null });
