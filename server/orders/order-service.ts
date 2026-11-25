import { generateOrderRef, isTerminal, transition, type Order, type OrderStatus } from "@/core/orders";
import { toInternationalMsisdn } from "@/core/trade/msisdn";
import type { CreateOrderRequest } from "@/features/orders/order.contract";
import { HttpError } from "@/server/lib/http";
import type { LightningProvider } from "@/server/providers/lightning/lightning-provider";
import type { MobileMoneyProvider } from "@/server/providers/momo/mobile-money-provider";
import type { Network } from "@/core/trade/types";
import type { QuoteService } from "@/server/quotes/quote-service";
import type { OrderEvents } from "./order-events";
import type { OrderRepository } from "./order-repository";

interface Deps {
  orders: OrderRepository;
  quotes: QuoteService;
  events: OrderEvents;
  lightning: LightningProvider;
  momo: (network: Network) => MobileMoneyProvider;
}

/** Owns order creation and every status change (validate → persist → publish). */
export class OrderService {
  constructor(private readonly deps: Deps) {}

  /** Creates an order, or returns the earlier one for a repeated Idempotency-Key. */
  async create(input: CreateOrderRequest, idempotencyKey?: string): Promise<{ order: Order; created: boolean }> {
    const { orders, quotes, lightning, momo } = this.deps;
    if (idempotencyKey) {
      const existing = await orders.findRefByIdempotencyKey(idempotencyKey);
      const order = existing && (await orders.findByRef(existing));
      if (order) return { order, created: false };
    }

    const quote = await quotes.claim(input.quoteId);
    if (quote.side === "buy" && !input.lightningAddress) throw new HttpError(422, "A Lightning address is required");

    const now = new Date();
    const order: Order = {
      ref: generateOrderRef(),
      side: quote.side,
      status: "AWAITING_PAYMENT",
      quote,
      network: input.network,
      msisdn: toInternationalMsisdn(input.phone),
      lightningAddress: quote.side === "buy" ? input.lightningAddress : undefined,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      history: [{ from: "QUOTED", to: "AWAITING_PAYMENT", at: now.toISOString() }],
    };

    if (order.side === "sell") {
      order.invoice = await lightning.createInvoice({
        sats: quote.sats,
        memo: order.ref,
        expiresAt: new Date(quote.expiresAt),
      });
    } else {
      const amountUgx = quote.youPay.value;
      await momo(order.network).requestToPay({ msisdn: order.msisdn, amountUgx, reference: order.ref });
    }

    await orders.insert(order);
    if (idempotencyKey) await orders.saveIdempotencyKey(idempotencyKey, order.ref);
    this.scheduleExpiry(order);
    return { order, created: true };
  }

  /** Reads an order, expiring it first if its payment window has passed. */
  async get(ref: string): Promise<Order | undefined> {
    const order = await this.deps.orders.findByRef(ref);
    if (order && this.isOverdue(order)) return this.advance(ref, "EXPIRED", "Payment window passed");
    return order;
  }

  async advance(ref: string, to: OrderStatus, reason?: string, patch?: Partial<Order>): Promise<Order> {
    const current = await this.deps.orders.findByRef(ref);
    if (!current) throw new HttpError(404, "Order not found");
    const next = { ...transition(current, to, new Date(), reason), ...patch };
    await this.deps.orders.update(next);
    this.deps.events.publish(next);
    return next;
  }

  private isOverdue(order: Order, now = new Date()) {
    return order.status === "AWAITING_PAYMENT" && new Date(order.quote.expiresAt) <= now;
  }

  private scheduleExpiry(order: Order) {
    const ms = new Date(order.quote.expiresAt).getTime() - Date.now();
    setTimeout(async () => {
      const latest = await this.deps.orders.findByRef(order.ref);
      if (latest && !isTerminal(latest.status) && this.isOverdue(latest)) {
        await this.advance(order.ref, "EXPIRED", "Payment window passed");
      }
    }, ms).unref?.();
  }
}
