import type { Order } from "@/core/orders";

/** Persistence port. In-memory today; Postgres (Drizzle) later. */
export interface OrderRepository {
  insert(order: Order): Promise<void>;
  update(order: Order): Promise<void>;
  findByRef(ref: string): Promise<Order | undefined>;
  findRefByIdempotencyKey(key: string): Promise<string | undefined>;
  saveIdempotencyKey(key: string, ref: string): Promise<void>;
}

export class InMemoryOrderRepository implements OrderRepository {
  private orders = new Map<string, Order>();
  private idempotency = new Map<string, string>();

  async insert(order: Order) {
    if (this.orders.has(order.ref)) throw new Error(`Duplicate order ref ${order.ref}`);
    this.orders.set(order.ref, order);
  }

  async update(order: Order) {
    this.orders.set(order.ref, order);
  }

  async findByRef(ref: string) {
    return this.orders.get(ref);
  }

  async findRefByIdempotencyKey(key: string) {
    return this.idempotency.get(key);
  }

  async saveIdempotencyKey(key: string, ref: string) {
    this.idempotency.set(key, ref);
  }
}
