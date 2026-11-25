export const ORDER_STATUSES = [
  "QUOTED",
  "AWAITING_PAYMENT",
  "FUNDED",
  "PAYING_OUT",
  "COMPLETED",
  "EXPIRED",
  "FAILED",
  "NEEDS_REVIEW",
  "REFUNDED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Allowed moves. Anything not listed is illegal. */
export const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  QUOTED: ["AWAITING_PAYMENT", "EXPIRED"],
  AWAITING_PAYMENT: ["FUNDED", "EXPIRED", "FAILED", "NEEDS_REVIEW"],
  FUNDED: ["PAYING_OUT", "NEEDS_REVIEW"],
  PAYING_OUT: ["COMPLETED", "NEEDS_REVIEW"],
  NEEDS_REVIEW: ["PAYING_OUT", "REFUNDED", "FAILED"],
  COMPLETED: [],
  EXPIRED: [],
  FAILED: [],
  REFUNDED: [],
};

export const isTerminal = (status: OrderStatus) => TRANSITIONS[status].length === 0;

export const canTransition = (from: OrderStatus, to: OrderStatus) => TRANSITIONS[from].includes(to);
