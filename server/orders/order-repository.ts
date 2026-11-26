import type { Order, OrderStatus, StatusChange } from "@/core/orders";
import type { Network, Side } from "@/core/trade/types";

/** One row of the ops console's order list. */
export interface OrderSummary {
  ref: string;
  side: Side;
  status: OrderStatus;
  network: Network;
  valueUgx: number;
  sats: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderQuery {
  statuses?: OrderStatus[];
  /** Only orders whose last change is older than this ("stuck"). */
  updatedBefore?: Date;
  /** Only orders changed at or after this (reconciliation window). */
  updatedAfter?: Date;
  /** Case-insensitive substring of the order ref. */
  search?: string;
  limit?: number;
}

export const toSummary = (o: Order): OrderSummary => ({
  ref: o.ref,
  side: o.side,
  status: o.status,
  network: o.network,
  valueUgx: o.quote.valueUgx,
  sats: o.quote.sats,
  createdAt: o.createdAt,
  updatedAt: o.updatedAt,
});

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

/** Orders in these statuses never moved money, so they don't count toward limits. */
export const NOT_COUNTED_FOR_LIMITS: OrderStatus[] = ["QUOTED", "EXPIRED", "FAILED", "REFUNDED"];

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
  /** Sell orders: the order whose Lightning invoice has this payment hash (webhooks). */
  findRefByInvoiceHash(paymentHash: string): Promise<string | undefined>;
  /** Newest change first. */
  list(query: OrderQuery): Promise<OrderSummary[]>;
  /** Trade value (UGX) of this number's orders on one side created since each date, excluding NOT_COUNTED_FOR_LIMITS. */
  usage(msisdn: string, side: Side, since: { day: Date; month: Date }): Promise<{ dayUgx: number; monthUgx: number }>;
  /** Trade value (UGX) of orders on one side that started paying out since `since` (desk-wide hourly cap). */
  payoutValueSince(side: Side, since: Date): Promise<number>;
  /** Payouts on one side that the system sent to review (PAYING_OUT → NEEDS_REVIEW) since `since`. */
  countPayoutFailures(side: Side, since: Date): Promise<number>;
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

  async findRefByInvoiceHash(paymentHash: string) {
    return [...this.orders.values()].find((o) => o.invoice?.paymentHash === paymentHash)?.ref;
  }

  async list({ statuses, updatedBefore, updatedAfter, search, limit = 100 }: OrderQuery) {
    return [...this.orders.values()]
      .filter((o) => !statuses?.length || statuses.includes(o.status))
      .filter((o) => !updatedBefore || new Date(o.updatedAt) < updatedBefore)
      .filter((o) => !updatedAfter || new Date(o.updatedAt) >= updatedAfter)
      .filter((o) => !search || o.ref.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit)
      .map(toSummary);
  }

  async usage(msisdn: string, side: Side, since: { day: Date; month: Date }) {
    const counted = [...this.orders.values()].filter((o) => o.msisdn === msisdn && o.side === side && !NOT_COUNTED_FOR_LIMITS.includes(o.status));
    const sum = (from: Date) => counted.filter((o) => new Date(o.createdAt) >= from).reduce((n, o) => n + o.quote.valueUgx, 0);
    return { dayUgx: sum(since.day), monthUgx: sum(since.month) };
  }

  async payoutValueSince(side: Side, since: Date) {
    return [...this.orders.values()]
      .filter((o) => o.side === side && o.history.some((h) => h.to === "PAYING_OUT" && new Date(h.at) >= since))
      .reduce((n, o) => n + o.quote.valueUgx, 0);
  }

  async countPayoutFailures(side: Side, since: Date) {
    return [...this.orders.values()]
      .filter((o) => o.side === side)
      .flatMap((o) => o.history)
      .filter((h) => h.from === "PAYING_OUT" && h.to === "NEEDS_REVIEW" && !h.actor && new Date(h.at) >= since).length;
  }
}
