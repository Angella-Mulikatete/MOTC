import type { Queue } from "bullmq";
import type { JobScheduler } from "./job-scheduler";
import { orderJobId, type OrderJob } from "./order-jobs";

/** Durable scheduling on Redis: delayed jobs survive restarts and are retried with backoff. */
export class BullMqScheduler implements JobScheduler {
  constructor(private readonly queue: Queue<OrderJob>) {}

  async schedule(job: OrderJob, delayMs: number) {
    await this.queue.add(job.name, job, {
      jobId: orderJobId(job),
      delay: Math.max(0, delayMs),
      attempts: 5,
      backoff: { type: "exponential", delay: 1_000 },
      removeOnComplete: { age: 24 * 3600 },
      removeOnFail: { age: 7 * 24 * 3600 },
    });
  }
}
