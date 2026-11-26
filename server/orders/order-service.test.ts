import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IllegalTransitionError } from "@/core/orders";
import { MockLightningProvider } from "@/server/providers/lightning/mock-lightning-provider";
import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { QuoteService } from "@/server/quotes/quote-service";
import { MockRateProvider } from "@/server/rates/mock-rate-provider";
import { InProcessScheduler } from "@/server/jobs/in-process-scheduler";
import { createOrderJobHandler } from "@/server/jobs/order-job-handler";
import type { OrderJob } from "@/server/jobs/order-jobs";
import { InMemoryOrderEventBus } from "./order-events";
import { InMemoryOrderRepository } from "./order-repository";
import { InMemoryLimitRepository } from "@/server/limits/limit-repository";
import { LimitService } from "@/server/limits/limit-service";
import { OrderService } from "./order-service";

function setup() {
  const quotes = new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider(330_000_000));
  const events = new InMemoryOrderEventBus();
  let handle: (job: OrderJob) => Promise<void> = async () => {};
  const scheduler = new InProcessScheduler((job) => handle(job));
  const service = new OrderService({
    orders: new InMemoryOrderRepository(),
    quotes,
    events,
    scheduler,
    lightning: new MockLightningProvider(),
  });
  handle = createOrderJobHandler(service, scheduler);
  return { quotes, events, scheduler, service };
}

const buyInput = (quoteId: string) => ({
  quoteId,
  network: "mtn" as const,
  phone: "0772 123 456",
  lightningAddress: "you@wallet.com",
});

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-11-24T10:00:00Z") }));
afterEach(() => vi.useRealTimers());

describe("OrderService", () => {
  it("creates a buy order awaiting MoMo payment, with a normalised phone", async () => {
    const { quotes, service } = setup();
    const quote = await quotes.create({ side: "buy", amount: 200_000, unit: "ugx" });
    const { order, created } = await service.create(buyInput(quote.id));

    expect(created).toBe(true);
    expect(order.status).toBe("AWAITING_PAYMENT");
    expect(order.msisdn).toBe("256772123456");
    expect(order.invoice).toBeUndefined();
  });

  it("creates a sell order with a Lightning invoice and no Lightning address", async () => {
    const { quotes, service } = setup();
    const quote = await quotes.create({ side: "sell", amount: 200_000, unit: "ugx" });
    const { order } = await service.create({ ...buyInput(quote.id), lightningAddress: undefined });

    expect(order.invoice?.bolt11).toMatch(/^lnbc/);
    expect(order.invoice?.expiresAt).toBe(quote.expiresAt);
    expect(order.lightningAddress).toBeUndefined();
  });

  it("returns the same order for a repeated idempotency key", async () => {
    const { quotes, service } = setup();
    const quote = await quotes.create({ side: "buy", amount: 200_000, unit: "ugx" });
    const first = await service.create(buyInput(quote.id), "key-1");
    const again = await service.create(buyInput("ignored"), "key-1");

    expect(again).toEqual({ order: first.order, created: false });
  });

  it("refuses to reuse a quote", async () => {
    const { quotes, service } = setup();
    const quote = await quotes.create({ side: "buy", amount: 200_000, unit: "ugx" });
    await service.create(buyInput(quote.id));
    await expect(service.create(buyInput(quote.id))).rejects.toMatchObject({ status: 409 });
  });

  it("refuses an expired quote", async () => {
    const { quotes, service } = setup();
    const quote = await quotes.create({ side: "buy", amount: 200_000, unit: "ugx" });
    vi.advanceTimersByTime(91_000);
    await expect(service.create(buyInput(quote.id))).rejects.toMatchObject({ status: 410 });
  });

  it("expires an unpaid order when its window passes and notifies subscribers", async () => {
    const { quotes, service, events } = setup();
    const quote = await quotes.create({ side: "buy", amount: 200_000, unit: "ugx" });
    const { order } = await service.create(buyInput(quote.id));
    const seen: string[] = [];
    events.subscribe(order.ref, (o) => seen.push(o.status));

    await vi.advanceTimersByTimeAsync(91_000);

    expect((await service.get(order.ref))?.status).toBe("EXPIRED");
    expect(seen).toEqual(["EXPIRED"]);
  });

  it("advances through the happy path and rejects illegal moves", async () => {
    const { quotes, service } = setup();
    const quote = await quotes.create({ side: "buy", amount: 200_000, unit: "ugx" });
    const { order } = await service.create(buyInput(quote.id));

    await service.advance(order.ref, "FUNDED");
    await service.advance(order.ref, "PAYING_OUT");
    const done = await service.advance(order.ref, "COMPLETED", undefined, { preimage: "ab" });

    expect(done.preimage).toBe("ab");
    await expect(service.advance(order.ref, "FUNDED")).rejects.toBeInstanceOf(IllegalTransitionError);
  });

  it("refuses an order over the number's limits without using up the quote", async () => {
    const quotes = new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider(330_000_000));
    const orders = new InMemoryOrderRepository();
    const limitRepo = new InMemoryLimitRepository();
    const service = new OrderService({
      orders,
      quotes,
      events: new InMemoryOrderEventBus(),
      scheduler: { schedule: async () => {} },
      lightning: new MockLightningProvider(),
      limits: new LimitService({ limits: limitRepo, orders }),
    });
    await limitRepo.setOverride("256772123456", "07•• ••• 456", "buy", { maxUgx: 100_000 }, { reason: "Suspicious", updatedBy: "admin:ops@motc.ug" });
    const quote = await quotes.create({ side: "buy", amount: 200_000, unit: "ugx" });

    await expect(service.create(buyInput(quote.id))).rejects.toMatchObject({ status: 422, message: "The maximum per trade is 100,000 UGX." });
    // Same quote, another number: still claimable.
    await expect(service.create({ ...buyInput(quote.id), phone: "0700 000 001" })).resolves.toMatchObject({ created: true });
  });
});
