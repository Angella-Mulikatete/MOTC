/**
 * Background worker: the only process that runs order jobs (expiry, payment steps)
 * and the scheduled ops jobs (treasury check, reconciliation).
 * Run with `bun run worker`. Scale by starting more copies; BullMQ hands each job to one.
 */
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const { Queue, Worker } = await import("bullmq");
const { env } = await import("@/server/env");
const { createRedis } = await import("@/server/lib/redis");
const { ORDER_QUEUE } = await import("@/server/jobs/order-jobs");
const { handleOrderJob } = await import("@/server/orders");
const { OPS_QUEUE, OPS_SCHEDULES } = await import("@/server/ops/ops-jobs");
const { handleOpsJob } = await import("@/server/ops");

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

// Scheduled ops jobs. One at a time per worker: a reconcile pass and a treasury check
// never race each other over the trading switches.
const opsQueue = new Queue(OPS_QUEUE, { connection: createRedis(REDIS_URL) });
for (const { id, repeat, job } of OPS_SCHEDULES) {
  await opsQueue.upsertJobScheduler(id, repeat, {
    name: job.name,
    data: job,
    opts: { removeOnComplete: { count: 100 }, removeOnFail: { age: 7 * 24 * 3600 } },
  });
}
const opsWorker = new Worker(OPS_QUEUE, (job) => handleOpsJob(job.data), { connection: createRedis(REDIS_URL), concurrency: 1 });
opsWorker.on("ready", () => log(`listening on queue "${OPS_QUEUE}" (${OPS_SCHEDULES.map((s) => s.id).join(", ")})`));
opsWorker.on("completed", (job, summary) => log(`ops    ${job.name}: ${summary}`));
opsWorker.on("failed", (job, error) => log(`ops failed ${job?.name}: ${error.message}`));
opsWorker.on("error", (error) => log(`ops error ${error.message}`));

async function shutdown(signal: string) {
  log(`${signal} received, finishing active jobs…`);
  await Promise.all([worker.close(), opsWorker.close()]);
  await opsQueue.close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
