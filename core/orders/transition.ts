import type { Order } from "./order";
import { canTransition, type OrderStatus } from "./status";

export class IllegalTransitionError extends Error {
  constructor(from: OrderStatus, to: OrderStatus) {
    super(`Illegal order transition ${from} → ${to}`);
    this.name = "IllegalTransitionError";
  }
}

/** Pure state-machine step: returns a new order or throws on an illegal move. */
export function transition(order: Order, to: OrderStatus, now: Date, reason?: string, actor?: string): Order {
  if (!canTransition(order.status, to)) throw new IllegalTransitionError(order.status, to);
  const at = now.toISOString();
  return {
    ...order,
    status: to,
    updatedAt: at,
    history: [...order.history, { from: order.status, to, at, reason, ...(actor && { actor }) }],
  };
}
