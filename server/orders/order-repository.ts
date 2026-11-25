import type { Order, StatusChange } from "@/core/orders";

/** Another writer updated the order first; re-read and retry. */
export class ConcurrencyError extends Error {
  constructor(ref: string) {
    super(`Order ${ref} was modified concurrently`);
    this.name = "ConcurrencyError";
  }
}

/** An order already exists for this Idempotency-Key. */
export class IdempotencyConflictError extends Error {
  constructor(key: string) {
    super(`Idempotency key already used: ${key}`);
    this.name = "IdempotencyConflictError";
  }
}

/** Persistence port for orders. */
export interface OrderRepository {
  /** Throws IdempotencyConflictError if `idempotencyKey` was already used. */
  insert(order: Order, idempotencyKey?: string): Promise<void>;
  /**
   * Persists `next` (the result of a transition) and records `change` in the audit trail.
   * `next.version` must equal the stored version, otherwise ConcurrencyError.
   * Returns the order with its new version.
   */
  update(next: Order, change: StatusChange): Promise<Order>;
  findByRef(ref: string): Promise<Order | undefined>;
  findRefByIdempotencyKey(key: string): Promise<string | undefined>;
}

export class InMemoryOrderRepository implements OrderRepository {
  private orders = new Map<string, Order>();
  private idempotency = new Map<string, string>();

  async insert(order: Order, idempotencyKey?: string) {
    if (this.orders.has(order.ref)) throw new Error(`Duplicate order ref ${order.ref}`);
    if (idempotencyKey && this.idempotency.has(idempotencyKey)) throw new IdempotencyConflictError(idempotencyKey);
    this.orders.set(order.ref, order);
    if (idempotencyKey) this.idempotency.set(idempotencyKey, order.ref);
  }

  async update(next: Order) {
    const stored = this.orders.get(next.ref);
    if (!stored || stored.version !== next.version) throw new ConcurrencyError(next.ref);
    const saved = { ...next, version: next.version + 1 };
    this.orders.set(next.ref, saved);
    return saved;
  }

  async findByRef(ref: string) {
    return this.orders.get(ref);
  }

  async findRefByIdempotencyKey(key: string) {
    return this.idempotency.get(key);
  }
}
