import {
  generateOrderRef,
  IllegalTransitionError,
  isTerminal,
  transition,
  type Order,
  type OrderStatus,
} from "@/core/orders";
import { toInternationalMsisdn } from "@/core/trade/msisdn";
import type { Network } from "@/core/trade/types";
import type { CreateOrderRequest } from "@/features/orders/order.contract";
import { HttpError } from "@/server/lib/http";
import type { LightningProvider } from "@/server/providers/lightning/lightning-provider";
import type { MobileMoneyProvider } from "@/server/providers/momo/mobile-money-provider";
import type { QuoteService } from "@/server/quotes/quote-service";
import type { OrderEvents } from "./order-events";
import { ConcurrencyError, IdempotencyConflictError, type OrderRepository } from "./order-repository";

const MAX_WRITE_ATTEMPTS = 3;

interface Deps {
  orders: OrderRepository;
  quotes: QuoteService;
  events: OrderEvents;
  lightning: LightningProvider;
  momo: (network: Network) => MobileMoneyProvider;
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

    const { orders, quotes, lightning, momo } = this.deps;
    const quote = await quotes.claim(input.quoteId);
    if (quote.side === "buy" && !input.lightningAddress) throw new HttpError(422, "A Lightning address is required");

    const now = new Date().toISOString();
    const order: Order = {
      ref: generateOrderRef(),
      side: quote.side,
      status: "AWAITING_PAYMENT",
      quote,
      network: input.network,
      msisdn: toInternationalMsisdn(input.phone),
      lightningAddress: quote.side === "buy" ? input.lightningAddress : undefined,
      createdAt: now,
      updatedAt: now,
      history: [{ from: "QUOTED", to: "AWAITING_PAYMENT", at: now }],
      version: 0,
    };

    if (order.side === "sell") {
      order.invoice = await lightning.createInvoice({ sats: quote.sats, memo: order.ref, expiresAt: new Date(quote.expiresAt) });
    } else {
      await momo(order.network).requestToPay({ msisdn: order.msisdn, amountUgx: quote.youPay.value, reference: order.ref });
    }

    try {
      await orders.insert(order, idempotencyKey);
    } catch (error) {
      // A concurrent request with the same key won the race: return its order.
      const winner = error instanceof IdempotencyConflictError && (await this.findByIdempotencyKey(idempotencyKey!));
      if (winner) return { order: winner, created: false };
      throw error;
    }
    this.scheduleExpiry(order);
    return { order, created: true };
  }

  /** Reads an order, expiring it first if its payment window has passed. */
  async get(ref: string): Promise<Order | undefined> {
    const order = await this.deps.orders.findByRef(ref);
    return order && this.isOverdue(order) ? this.expire(ref) : order;
  }

  /** Applies a transition with optimistic locking, retrying on concurrent writes. */
  async advance(ref: string, to: OrderStatus, reason?: string, patch?: OrderPatch): Promise<Order> {
    for (let attempt = 1; ; attempt++) {
      const current = await this.deps.orders.findByRef(ref);
      if (!current) throw new HttpError(404, "Order not found");
      const next = { ...transition(current, to, new Date(), reason), ...patch };
      try {
        const saved = await this.deps.orders.update(next, next.history[next.history.length - 1]);
        this.deps.events.publish(saved);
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

  /** Expires an overdue order; if something else moved it first, returns its latest state. */
  private async expire(ref: string) {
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

  private scheduleExpiry(order: Order) {
    const ms = new Date(order.quote.expiresAt).getTime() - Date.now();
    setTimeout(async () => {
      const latest = await this.deps.orders.findByRef(order.ref);
      if (latest && !isTerminal(latest.status) && this.isOverdue(latest)) await this.expire(order.ref);
    }, ms).unref?.();
  }
}
