import { IllegalTransitionError } from "@/core/orders";
import { HttpError } from "@/server/lib/http";
import type { OrderService } from "@/server/orders/order-service";
import type { PaymentWorkflow } from "@/server/payments/payment-workflow";
import type { JobScheduler } from "./job-scheduler";
import { isPaymentJob, type OrderJob } from "./order-jobs";

/**
 * Executes one order job. Shared by the in-process scheduler and the BullMQ worker,
 * so both paths run identical business logic.
 *
 * Dependent steps are chained: the next step is only scheduled after this one
 * commits. Scheduling them all up front would rely on timers firing in order,
 * which breaks after worker downtime or with concurrent processing.
 *
 * A step that no longer applies (order already moved on, or gone) ends the chain
 * as a no-op rather than failing: retrying it could never succeed.
 */
export function createOrderJobHandler(service: OrderService, scheduler: JobScheduler, workflow?: PaymentWorkflow) {
  return async (job: OrderJob): Promise<void> => {
    try {
      if (isPaymentJob(job)) {
        if (!workflow) throw new Error(`No payment workflow configured for ${job.name}`);
        await workflow.run(job);
        return;
      }
      if (job.name === "expire-order") {
        await service.expireIfOverdue(job.ref);
        return;
      }
      await service.advance(job.ref, job.to, job.reason, job.patch);
    } catch (error) {
      if (error instanceof IllegalTransitionError) return;
      if (error instanceof HttpError && error.status === 404) return;
      throw error;
    }

    const [next, ...rest] = job.then ?? [];
    if (next) {
      const { afterMs, ...step } = next;
      await scheduler.schedule({ name: "advance-order", ref: job.ref, ...step, then: rest }, afterMs);
    }
  };
}
