/**
 * Background worker: the only process that runs order jobs (expiry, payment steps).
 * Run with `bun run worker`. Scale by starting more copies; BullMQ hands each job to one.
 */
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const { Worker } = await import("bullmq");
const { env } = await import("@/server/env");
const { createRedis } = await import("@/server/lib/redis");
const { ORDER_QUEUE } = await import("@/server/jobs/order-jobs");
const { handleOrderJob } = await import("@/server/orders");

const { REDIS_URL } = env();
if (!REDIS_URL) {
  console.error("[worker] REDIS_URL is not set; nothing to process (see .env.example).");
  process.exit(1);
}

const log = (msg: string) => console.log(`[worker] ${new Date().toISOString()} ${msg}`);

const worker = new Worker(ORDER_QUEUE, (job) => handleOrderJob(job.data), {
  connection: createRedis(REDIS_URL),
  concurrency: 10,
});

worker.on("ready", () => log(`listening on queue "${ORDER_QUEUE}"`));
worker.on("completed", (job) => log(`done   ${job.id}`));
worker.on("failed", (job, error) => log(`failed ${job?.id} (attempt ${job?.attemptsMade}): ${error.message}`));
worker.on("error", (error) => log(`error  ${error.message}`));

async function shutdown(signal: string) {
  log(`${signal} received, finishing active jobs…`);
  await worker.close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
