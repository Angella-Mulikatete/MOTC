import type { Order, Quote, StatusChange } from "@/core/orders";
import type { Currency, Side } from "@/core/trade/types";
import type { lnInvoices, orderEvents, orders, quotes } from "./schema";

type QuoteRow = typeof quotes.$inferSelect;
type OrderRow = typeof orders.$inferSelect;
type InvoiceRow = typeof lnInvoices.$inferSelect;
type EventRow = typeof orderEvents.$inferSelect;

const payCurrency: Record<Side, Currency> = { buy: "UGX", sell: "SATS" };
const receiveCurrency: Record<Side, Currency> = { buy: "SATS", sell: "UGX" };

// Row ↔ domain mapping lives here so repositories stay about queries.

export function quoteToRow(q: Quote): typeof quotes.$inferInsert {
  return {
    id: q.id,
    side: q.side,
    amountUgx: q.valueUgx,
    amountSats: q.sats,
    rateUgxPerBtc: q.rateUgxPerBtc,
    feeBps: q.feeBps,
    feeUgx: q.feeUgx,
    youPay: q.youPay.value,
    youReceive: q.youReceive.value,
    createdAt: new Date(q.createdAt),
    expiresAt: new Date(q.expiresAt),
  };
}

export function quoteFromRow(r: QuoteRow): Quote {
  return {
    id: r.id,
    side: r.side,
    rateUgxPerBtc: r.rateUgxPerBtc,
    feeBps: r.feeBps,
    valueUgx: r.amountUgx,
    feeUgx: r.feeUgx,
    sats: r.amountSats,
    youPay: { currency: payCurrency[r.side], value: r.youPay },
    youReceive: { currency: receiveCurrency[r.side], value: r.youReceive },
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
  };
}

export const eventFromRow = (e: EventRow): StatusChange => ({
  from: e.fromStatus,
  to: e.toStatus,
  at: e.at.toISOString(),
  ...(e.reason ? { reason: e.reason } : {}),
  ...(e.actor !== "system" ? { actor: e.actor } : {}),
});

interface OrderParts {
  order: OrderRow;
  quote: QuoteRow;
  invoice: InvoiceRow | null;
  events: EventRow[];
  msisdn: string;
}

export function orderFromRows({ order, quote, invoice, events, msisdn }: OrderParts): Order {
  return {
    ref: order.ref,
    side: order.side,
    status: order.status,
    quote: quoteFromRow(quote),
    network: order.network,
    msisdn,
    lightningAddress: order.lightningAddress ?? undefined,
    invoice: invoice
      ? { bolt11: invoice.bolt11, paymentHash: invoice.paymentHash, expiresAt: invoice.expiresAt.toISOString() }
      : undefined,
    preimage: order.preimage ?? undefined,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    history: events.map(eventFromRow),
    version: order.version,
  };
}
