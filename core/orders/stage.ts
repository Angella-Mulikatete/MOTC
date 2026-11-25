import type { OrderStatus } from "./status";

/** What the user sees: the doc's Pending → Confirming → Completed, plus outcomes. */
export const ORDER_STAGES = ["pending", "confirming", "completed", "expired", "attention", "refunded"] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

const stageByStatus: Record<OrderStatus, OrderStage> = {
  QUOTED: "pending",
  AWAITING_PAYMENT: "pending",
  FUNDED: "confirming",
  PAYING_OUT: "confirming",
  COMPLETED: "completed",
  EXPIRED: "expired",
  FAILED: "attention",
  NEEDS_REVIEW: "attention",
  REFUNDED: "refunded",
};

export const toStage = (status: OrderStatus): OrderStage => stageByStatus[status];

/** The happy path shown as a timeline. */
export const PROGRESS_STAGES = ["pending", "confirming", "completed"] as const satisfies readonly OrderStage[];
