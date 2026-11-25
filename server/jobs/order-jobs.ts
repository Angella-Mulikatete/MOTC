import type { OrderStatus } from "@/core/orders";
import type { OrderPatch } from "@/server/orders/order-service";

export const ORDER_QUEUE = "orders";

/** One status change, optionally followed by more. */
export interface AdvanceStep {
  to: OrderStatus;
  reason: string;
  patch?: OrderPatch;
}

/** A step that runs `afterMs` after the previous one succeeded. */
export interface ChainedStep extends AdvanceStep {
  afterMs: number;
}

/** Real money-moving steps (see server/payments/payment-workflow.ts). */
export const PAYMENT_JOBS = ["collect-momo", "confirm-collection", "pay-lightning", "watch-invoice", "pay-momo", "confirm-transfer"] as const;
export type PaymentJobName = (typeof PAYMENT_JOBS)[number];

/** Everything the worker can be asked to do to an order. */
export type OrderJob =
  | { name: "expire-order"; ref: string }
  | ({ name: "advance-order"; ref: string; then?: ChainedStep[] } & AdvanceStep)
  /** `attempt` numbers repeated polls of the same step. */
  | { name: PaymentJobName; ref: string; attempt: number };

export const isPaymentJob = (job: OrderJob): job is Extract<OrderJob, { name: PaymentJobName }> =>
  (PAYMENT_JOBS as readonly string[]).includes(job.name);

/**
 * Deterministic job ids make scheduling idempotent: the same step for the same
 * order is only ever queued once. Polls include their attempt number, because
 * a completed job keeps its id for a while and would block the next poll.
 * (BullMQ ids may not contain ":".)
 */
export function orderJobId(job: OrderJob) {
  if (job.name === "expire-order") return `expire-${job.ref}`;
  if (job.name === "advance-order") return `advance-${job.ref}-${job.to}`;
  return `${job.name}-${job.ref}-${job.attempt}`;
}
