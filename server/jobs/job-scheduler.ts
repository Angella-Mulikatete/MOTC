import type { OrderJob } from "./order-jobs";

/** Port for deferred work. In-process timers for single-instance dev; BullMQ in production. */
export interface JobScheduler {
  schedule(job: OrderJob, delayMs: number): Promise<void>;
}
