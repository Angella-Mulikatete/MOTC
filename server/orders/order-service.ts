import {
  generateOrderRef,
  IllegalTransitionError,
  transition,
  type Order,
  type OrderStatus,
} from "@/core/orders";
import { toInternationalMsisdn } from "@/core/trade/msisdn";
import type { CreateOrderRequest } from "@/features/orders/order.contract";
import { HttpError } from "@/server/lib/http";
import type { LimitService } from "@/server/limits/limit-service";
import type { LightningProvider } from "@/server/providers/lightning/lightning-provider";
import type { JobScheduler } from "@/server/jobs/job-scheduler";
import type { QuoteService } from "@/server/quotes/quote-service";
import type { OrderEventBus } from "./order-events";
import { ConcurrencyError, IdempotencyConflictError, type OrderRepository } from "./order-repository";
import { toPublicOrder } from "./to-public-order";

const MAX_WRITE_ATTEMPTS = 3;

interface Deps {
  orders: OrderRepository;
  quotes: QuoteService;
  events: OrderEventBus;
  scheduler: JobScheduler;
  lightning: LightningProvider;
  /** Per-number limits, checked before the quote is claimed so a refused order doesn't burn it. */
  limits?: Pick<LimitService, "checkOrder">;
}

/** Fields a status change may set alongside the new status. */
export type OrderPatch = Pick<Partial<Order>, "preimage">;

/** Owns order creation and every status change (validate → persist → publish). */
export class OrderService {
  constructor(private readonly deps: Deps) {}

  /** Creates an order, or returns the earlier one for a repeated Idempotency-Key. */
  async create(input: CreateOrderRequest, idempotencyKey?: string): Promise<{ order: Order; created: boolean }> {
    const existing = idempotencyKey && (await this.findByIdempotencyKey(idempotencyKey));
    if (existing) return { order: existing, created: false };

    const { orders, quotes, lightning, limits } = this.deps;
    const msisdn = toInternationalMsisdn(input.phone);
    const unclaimed = limits && (await quotes.find(input.quoteId));
    if (unclaimed) await limits.checkOrder(unclaimed.side, msisdn, unclaimed.valueUgx);
    const quote = await quotes.claim(input.quoteId);
    if (quote.side === "buy" && !input.lightningAddress) throw new HttpError(422, "A Lightning address is required");

    const now = new Date().toISOString();
    const order: Order = {
      ref: generateOrderRef(),
      side: quote.side,
      status: "AWAITING_PAYMENT",
      quote,
      network: input.network,
      msisdn,
      lightningAddress: quote.side === "buy" ? input.lightningAddress : undefined,
      createdAt: now,
      updatedAt: now,
      history: [{ from: "QUOTED", to: "AWAITING_PAYMENT", at: now }],
      version: 0,
    };

    if (order.side === "sell") {
      order.invoice = await lightning.createInvoice({
        sats: quote.sats,
        memo: `MOTC ${order.ref}`,
        expiresAt: new Date(quote.expiresAt),
        externalId: order.ref,
      });
    }
    // Buy: the mobile money prompt is sent by the collect-momo job, not inside this request.

    try {
      await orders.insert(order, idempotencyKey);
    } catch (error) {
      // A concurrent request with the same key won the race: return its order.
      const winner = error instanceof IdempotencyConflictError && (await this.findByIdempotencyKey(idempotencyKey!));
      if (winner) return { order: winner, created: false };
      throw error;
    }
    await this.deps.scheduler.schedule({ name: "expire-order", ref: order.ref }, Date.parse(quote.expiresAt) - Date.now());
    return { order, created: true };
  }

  /** Reads an order exactly as stored (jobs use this to detect late payments). */
  peek(ref: string): Promise<Order | undefined> {
    return this.deps.orders.findByRef(ref);
  }

  /** Reads an order, expiring it first if its payment window has passed. */
  async get(ref: string): Promise<Order | undefined> {
    const order = await this.deps.orders.findByRef(ref);
    return order && this.isOverdue(order) ? this.expireIfOverdue(ref) : order;
  }

  /** Applies a transition with optimistic locking, retrying on concurrent writes. */
  async advance(ref: string, to: OrderStatus, reason?: string, patch?: OrderPatch, actor?: string): Promise<Order> {
    for (let attempt = 1; ; attempt++) {
      const current = await this.deps.orders.findByRef(ref);
      if (!current) throw new HttpError(404, "Order not found");
      const next = { ...transition(current, to, new Date(), reason, actor), ...patch };
      try {
        const saved = await this.deps.orders.update(next, next.history[next.history.length - 1]);
        await this.deps.events.publish(toPublicOrder(saved));
        return saved;
      } catch (error) {
        if (!(error instanceof ConcurrencyError) || attempt >= MAX_WRITE_ATTEMPTS) throw error;
      }
    }
  }

  private async findByIdempotencyKey(key: string) {
    const ref = await this.deps.orders.findRefByIdempotencyKey(key);
    return ref ? this.deps.orders.findByRef(ref) : undefined;
  }

  /**
   * Expires the order if its payment window has passed and it is still unpaid.
   * If something else moved it first, returns its latest state instead.
   */
  async expireIfOverdue(ref: string): Promise<Order | undefined> {
    const order = await this.deps.orders.findByRef(ref);
    if (!order || !this.isOverdue(order)) return order;
    try {
      return await this.advance(ref, "EXPIRED", "Payment window passed");
    } catch (error) {
      if (error instanceof IllegalTransitionError) return this.deps.orders.findByRef(ref);
      throw error;
    }
  }

  private isOverdue(order: Order, now = new Date()) {
    return order.status === "AWAITING_PAYMENT" && new Date(order.quote.expiresAt) <= now;
  }
}
