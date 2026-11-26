import { beforeEach, describe, expect, it } from "vitest";
import type { Order, OrderStatus } from "@/core/orders";
import type { Side } from "@/core/trade/types";
import { InMemorySettingsRepository } from "@/server/admin/settings-repository";
import { RecordingAlerts } from "@/server/ops/ops-alerts";
import { InMemoryOrderEventBus } from "@/server/orders/order-events";
import { InMemoryOrderRepository } from "@/server/orders/order-repository";
import { OrderService } from "@/server/orders/order-service";
import { InMemoryPaymentRecordRepository } from "@/server/payments/payment-records";
import type { InvoiceStatus, LightningProvider } from "@/server/providers/lightning/lightning-provider";
import type { MomoStatus } from "@/server/providers/momo/mobile-money-provider";
import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { QuoteService } from "@/server/quotes/quote-service";
import { MockRateProvider } from "@/server/rates/mock-rate-provider";
import { InMemoryFindingRepository } from "./finding-repository";
import { RECONCILE_ACTOR, Reconciler } from "./reconciler";

const MIN = 60_000;

/** Provider truth, keyed by provider ref / payment hash. */
let momoStatus: Map<string, MomoStatus>;
let invoiceStatus: Map<string, InvoiceStatus>;
let hashes: number;

const lightning: LightningProvider = {
  name: "scripted",
  createInvoice: async ({ expiresAt }) => ({ bolt11: "lnbcrt1", paymentHash: `hash-${++hashes}`, expiresAt: expiresAt.toISOString() }),
  getInvoiceStatus: async (hash) => ({ status: invoiceStatus.get(hash) ?? "PENDING" }),
  payInvoice: async () => ({ status: "PENDING" }),
  getBalanceSats: async () => 0,
};

let orders: InMemoryOrderRepository;
let service: OrderService;
let quotes: QuoteService;
let records: InMemoryPaymentRecordRepository;
let findings: InMemoryFindingRepository;
let settings: InMemorySettingsRepository;
let alerts: RecordingAlerts;
let now: number;
let reconciler: Reconciler;

beforeEach(() => {
  momoStatus = new Map();
  invoiceStatus = new Map();
  hashes = 0;
  orders = new InMemoryOrderRepository();
  quotes = new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider());
  service = new OrderService({ orders, quotes, events: new InMemoryOrderEventBus(), scheduler: { schedule: async () => {} }, lightning });
  records = new InMemoryPaymentRecordRepository();
  findings = new InMemoryFindingRepository();
  settings = new InMemorySettingsRepository();
  alerts = new RecordingAlerts();
  now = Date.now() + 20 * MIN; // every order created below is "stale"
  reconciler = new Reconciler({
    orders,
    service,
    records,
    lightning,
    momo: () => ({
      getCollectionStatus: async (ref) => ({ status: momoStatus.get(ref) ?? "PENDING" }),
      getTransferStatus: async (ref) => ({ status: momoStatus.get(ref) ?? "PENDING" }),
    }),
    findings,
    settings,
    alerts,
    pauseAfter: 3,
    staleAfterMs: 15 * MIN,
    now: () => now,
  });
});

/** An order walked to `path`'s last status, with the given money legs recorded. */
async function order(side: Side, path: OrderStatus[], legs: { collect?: MomoStatus; payout?: MomoStatus; ln?: "SUCCEEDED" | "FAILED"; invoice?: InvoiceStatus } = {}): Promise<Order> {
  const quote = await quotes.create({ side, amount: 200_000, unit: "ugx" });
  const { order: o } = await service.create({ quoteId: quote.id, network: "mtn", phone: "0772123456", lightningAddress: side === "buy" ? "you@wallet.com" : undefined });
  for (const to of path) await service.advance(o.ref, to);
  const base = { orderRef: o.ref, network: "mtn" as const, amountUgx: 200_000, status: "PENDING" as const };
  if (legs.collect) {
    await records.saveMomo({ ...base, direction: "collect", providerRef: `${o.ref}-C` });
    momoStatus.set(`${o.ref}-C`, legs.collect);
  }
  if (legs.payout) {
    await records.saveMomo({ ...base, direction: "payout", providerRef: `${o.ref}-D` });
    momoStatus.set(`${o.ref}-D`, legs.payout);
  }
  if (legs.ln) await records.saveLnPayment({ orderRef: o.ref, bolt11: "lnbc1", paymentHash: "ph", amountSats: 60_000, status: legs.ln, attempts: 1 });
  if (legs.invoice) invoiceStatus.set(o.invoice!.paymentHash, legs.invoice);
  return (await service.peek(o.ref))!;
}

const run = () => reconciler.run({ windowMs: 24 * 60 * MIN });
const statusOf = async (ref: string) => (await service.peek(ref))?.status;

describe("Reconciler", () => {
  it("finds nothing when every order matches what the providers say", async () => {
    await order("buy", ["FUNDED", "PAYING_OUT", "COMPLETED"], { collect: "SUCCESSFUL", ln: "SUCCEEDED" });
    await order("sell", ["FUNDED", "PAYING_OUT", "COMPLETED"], { invoice: "PAID", payout: "SUCCESSFUL" });
    await order("buy", ["EXPIRED"], { collect: "FAILED" });
    await order("sell", ["EXPIRED"], { invoice: "EXPIRED" });

    expect(await run()).toEqual({ checked: 4, newFindings: 0, errors: 0 });
    expect(alerts.alerts).toEqual([]);
  });

  it("flags a customer payment the order never picked up and moves the order to review", async () => {
    const buy = await order("buy", ["EXPIRED"], { collect: "SUCCESSFUL" });
    const sell = await order("sell", [], { invoice: "PAID" });

    expect(await run()).toMatchObject({ newFindings: 2 });
    // Order-independent: both orders can share an updated_at millisecond.
    expect(findings.findings.map((f) => [f.orderRef, f.kind, f.detail]).sort()).toEqual(
      [
        [buy.ref, "paid_not_progressed", "MTN collection SUCCESSFUL, but order is EXPIRED"],
        [sell.ref, "paid_not_progressed", "Lightning invoice PAID, but order is AWAITING_PAYMENT"],
      ].sort(),
    );
    expect(await statusOf(buy.ref)).toBe("NEEDS_REVIEW");
    expect((await service.peek(sell.ref))?.history.at(-1)).toMatchObject({ to: "NEEDS_REVIEW", actor: RECONCILE_ACTOR, reason: "Reconciliation: Lightning invoice PAID, but order is AWAITING_PAYMENT" });
  });

  it("flags a payout that went through while the order is still open", async () => {
    const sell = await order("sell", ["FUNDED", "PAYING_OUT"], { invoice: "PAID", payout: "SUCCESSFUL" });
    await run();
    expect(findings.findings).toMatchObject([{ orderRef: sell.ref, kind: "payout_sent_order_open", detail: "MTN payout SUCCESSFUL, but order is PAYING_OUT" }]);
    expect(await statusOf(sell.ref)).toBe("NEEDS_REVIEW");
  });

  it("flags a completed order whose legs the providers don't confirm, leaving its final status alone", async () => {
    const buy = await order("buy", ["FUNDED", "PAYING_OUT", "COMPLETED"], { collect: "PENDING" });
    await run();
    expect(findings.findings.map((f) => f.kind)).toEqual(["completed_payment_unconfirmed", "completed_payout_unconfirmed"]);
    expect(await statusOf(buy.ref)).toBe("COMPLETED");
  });

  it("leaves recent in-flight orders to their polling jobs, and orders outside the window alone", async () => {
    await order("buy", [], { collect: "SUCCESSFUL" });
    now = Date.now(); // just created: not stale yet
    expect(await run()).toMatchObject({ checked: 0 });

    now = Date.now() + 2 * 24 * 60 * MIN; // two days later, outside the 24 h window
    expect(await run()).toMatchObject({ checked: 0 });
  });

  it("records a repeated mismatch once", async () => {
    await order("buy", ["FUNDED", "PAYING_OUT", "COMPLETED"], { collect: "SUCCESSFUL" });
    await run();
    expect(await run()).toMatchObject({ newFindings: 0 });
    expect(findings.findings).toHaveLength(1);
  });

  it("pauses a side once its open findings reach the threshold, and doesn't override an existing pause", async () => {
    for (let i = 0; i < 3; i++) await order("sell", ["FUNDED", "PAYING_OUT", "COMPLETED"], { invoice: "PAID" });
    await run();
    expect((await settings.getTrading()).sell).toMatchObject({ paused: true, by: RECONCILE_ACTOR, reason: "3 unresolved reconciliation findings" });
    expect((await settings.getTrading()).buy.paused).toBe(false);

    await settings.setSide("buy", { paused: true, reason: "Manual", by: "ops@motc.ug" }, "admin:ops@motc.ug");
    for (let i = 0; i < 3; i++) await order("buy", ["FUNDED", "PAYING_OUT", "COMPLETED"], { collect: "SUCCESSFUL" });
    await run();
    expect((await settings.getTrading()).buy).toMatchObject({ by: "ops@motc.ug" });
  });

  it("skips an order whose provider can't be reached and checks the rest", async () => {
    const broken = await order("buy", ["EXPIRED"], { collect: "SUCCESSFUL" });
    const ok = await order("sell", ["EXPIRED"], { invoice: "PAID" });
    const momo = reconciler["deps"].momo;
    reconciler["deps"].momo = (n) => ({ ...momo(n), getCollectionStatus: async () => Promise.reject(new Error("[mtn] HTTP 503")) });

    expect(await run()).toMatchObject({ checked: 1, newFindings: 1, errors: 1 });
    expect(findings.findings.map((f) => f.orderRef)).toEqual([ok.ref]);
    expect(alerts.alerts.find((a) => a.level === "warning")?.message).toBe(`${broken.ref} not checked: [mtn] HTTP 503`);
  });
});
