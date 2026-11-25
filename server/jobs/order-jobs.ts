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

/** Everything the worker can be asked to do to an order. */
export type OrderJob =
  | { name: "expire-order"; ref: string }
  | ({ name: "advance-order"; ref: string; then?: ChainedStep[] } & AdvanceStep);

/**
 * Deterministic job ids make scheduling idempotent: the same step for the same
 * order is only ever queued once. (BullMQ ids may not contain ":".)
 */
export const orderJobId = (job: OrderJob) =>
  job.name === "expire-order" ? `expire-${job.ref}` : `advance-${job.ref}-${job.to}`;
