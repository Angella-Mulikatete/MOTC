import type { Order } from "@/core/orders";

type Listener = (order: Order) => void;

/** Observer: per-order subscriptions, used to push status changes to SSE streams. */
export class OrderEvents {
  private listeners = new Map<string, Set<Listener>>();

  subscribe(ref: string, listener: Listener) {
    const set = this.listeners.get(ref) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(ref, set);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(ref);
    };
  }

  publish(order: Order) {
    this.listeners.get(order.ref)?.forEach((listener) => listener(order));
  }
}
