import type { PublicOrder } from "@/features/orders/order.contract";

export type OrderListener = (order: PublicOrder) => void;

/**
 * Observer port for live order updates. Carries the masked public view only,
 * so no phone numbers ever travel through the bus.
 */
export interface OrderEventBus {
  publish(order: PublicOrder): Promise<void>;
  subscribe(ref: string, listener: OrderListener): () => void;
  /** Resolves once subscriptions are live, so a caller can read state without missing updates. */
  ready(): Promise<void>;
}

/** Per-ref listener registry; used directly in-process and as the local fan-out for Redis. */
export class LocalListeners {
  private listeners = new Map<string, Set<OrderListener>>();

  add(ref: string, listener: OrderListener) {
    const set = this.listeners.get(ref) ?? new Set<OrderListener>();
    set.add(listener);
    this.listeners.set(ref, set);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(ref);
    };
  }

  emit(order: PublicOrder) {
    this.listeners.get(order.ref)?.forEach((listener) => listener(order));
  }
}

/** Single-process bus (no Redis): only streams on this instance see updates. */
export class InMemoryOrderEventBus implements OrderEventBus {
  private readonly local = new LocalListeners();

  async publish(order: PublicOrder) {
    this.local.emit(order);
  }

  subscribe(ref: string, listener: OrderListener) {
    return this.local.add(ref, listener);
  }

  async ready() {}
}
