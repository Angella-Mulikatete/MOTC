import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/server/db/client";
import { env } from "@/server/env";
import { createRedis } from "@/server/lib/redis";
import { singleton } from "@/server/lib/singleton";

const TIMEOUT_MS = 3_000;

const withTimeout = <T>(work: Promise<T>) =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out")), TIMEOUT_MS))]);

async function check(name: string, configured: boolean, probe: () => Promise<unknown>) {
  if (!configured) return [name, "not configured"] as const;
  try {
    await withTimeout(probe());
    return [name, "ok"] as const;
  } catch (error) {
    // Public endpoint: details (hosts, addresses) go to the log only.
    console.error(`[health] ${name} down: ${(error as Error).message}`);
    return [name, "down"] as const;
  }
}

/** Liveness for the host (Railway health check): 200 when Postgres and Redis answer, 503 otherwise. No secrets in the body. */
export async function GET() {
  await connection();
  const { DATABASE_URL, REDIS_URL } = env();
  const checks = Object.fromEntries(
    await Promise.all([
      check("postgres", !!DATABASE_URL, () => getDb(DATABASE_URL!).execute(sql`select 1`)),
      check("redis", !!REDIS_URL, () => singleton("health-redis", () => createRedis(REDIS_URL!)).ping()),
    ]),
  );
  const healthy = Object.values(checks).every((v) => v !== "down");
  return Response.json({ status: healthy ? "ok" : "down", checks }, { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
