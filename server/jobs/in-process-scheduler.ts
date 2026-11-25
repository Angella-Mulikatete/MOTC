import type { JobScheduler } from "./job-scheduler";
import { orderJobId, type OrderJob } from "./order-jobs";

/**
 * setTimeout-based scheduler: no Redis needed, but jobs live in this process only
 * and are lost on restart. Used when REDIS_URL is unset (tests, quick dev).
 */
export class InProcessScheduler implements JobScheduler {
  private readonly pending = new Set<string>();

  constructor(private readonly run: (job: OrderJob) => Promise<void>) {}

  async schedule(job: OrderJob, delayMs: number) {
    const id = orderJobId(job);
    if (this.pending.has(id)) return;
    this.pending.add(id);
    setTimeout(() => {
      this.pending.delete(id);
      this.run(job).catch((error) => console.error(`[jobs] ${id} failed`, error));
    }, Math.max(0, delayMs)).unref?.();
  }
}
