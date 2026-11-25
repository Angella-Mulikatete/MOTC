import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryOrderEventBus } from "@/server/orders/order-events";
import { InMemoryOrderRepository } from "@/server/orders/order-repository";
import { OrderService } from "@/server/orders/order-service";
import { MockLightningProvider } from "@/server/providers/lightning/mock-lightning-provider";
import { MockMobileMoneyProvider } from "@/server/providers/momo/mock-mobile-money-provider";
import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { QuoteService } from "@/server/quotes/quote-service";
import { MockRateProvider } from "@/server/rates/mock-rate-provider";
import type { JobScheduler } from "./job-scheduler";
import { InProcessScheduler } from "./in-process-scheduler";
import { createOrderJobHandler } from "./order-job-handler";
import type { OrderJob } from "./order-jobs";
import { scheduleSimulation } from "./payment-simulation";

function setup(schedulerOverride?: JobScheduler) {
  const quotes = new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider());
  let handle: (job: OrderJob) => Promise<void> = async () => {};
  const scheduler = schedulerOverride ?? new InProcessScheduler((job) => handle(job));
  const service = new OrderService({
    orders: new InMemoryOrderRepository(),
    quotes,
    events: new InMemoryOrderEventBus(),
    scheduler,
    lightning: new MockLightningProvider(),
    momo: (network) => new MockMobileMoneyProvider(network),
  });
  handle = createOrderJobHandler(service, scheduler);
  const newBuy = async () => {
    const quote = await quotes.create({ side: "buy", amount: 200_000, unit: "ugx" });
    return (await service.create({ quoteId: quote.id, network: "mtn", phone: "0772123456", lightningAddress: "you@wallet.com" })).order;
  };
  return { service, scheduler, handle: (job: OrderJob) => handle(job), newBuy };
}

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-11-25T10:00:00Z") }));
afterEach(() => vi.useRealTimers());

describe("order job chains", () => {
  it("runs the simulated buy to completion, one step after another", async () => {
    const { service, scheduler, newBuy } = setup();
    const order = await newBuy();
    await scheduleSimulation(scheduler, order);

    await vi.advanceTimersByTimeAsync(6_000);
    expect((await service.get(order.ref))?.status).toBe("FUNDED");
    await vi.advanceTimersByTimeAsync(5_000);

    const done = await service.get(order.ref);
    expect(done?.status).toBe("COMPLETED");
    expect(done?.preimage).toMatch(/^[0-9a-f]{64}$/);
    expect(done?.history.map((h) => h.to)).toEqual(["AWAITING_PAYMENT", "FUNDED", "PAYING_OUT", "COMPLETED"]);
  });

  it("only schedules the next step after the current one commits", async () => {
    const scheduled: OrderJob[] = [];
    const recorder: JobScheduler = { schedule: async (job) => void scheduled.push(job) };
    const { newBuy, handle } = setup(recorder);
    const order = await newBuy();
    scheduled.length = 0; // ignore the expiry job

    await handle({
      name: "advance-order",
      ref: order.ref,
      to: "FUNDED",
      reason: "test",
      then: [
        { afterMs: 2_000, to: "PAYING_OUT", reason: "next" },
        { afterMs: 3_000, to: "COMPLETED", reason: "last" },
      ],
    });

    expect(scheduled).toEqual([
      { name: "advance-order", ref: order.ref, to: "PAYING_OUT", reason: "next", then: [{ afterMs: 3_000, to: "COMPLETED", reason: "last" }] },
    ]);
  });

  it("ends the chain quietly when a step no longer applies", async () => {
    const scheduled: OrderJob[] = [];
    const recorder: JobScheduler = { schedule: async (job) => void scheduled.push(job) };
    const { service, newBuy, handle } = setup(recorder);
    const order = await newBuy();
    await service.advance(order.ref, "EXPIRED", "test");
    scheduled.length = 0;

    await expect(
      handle({ name: "advance-order", ref: order.ref, to: "FUNDED", reason: "late", then: [{ afterMs: 1, to: "PAYING_OUT", reason: "x" }] }),
    ).resolves.toBeUndefined();
    expect(scheduled).toEqual([]);
    expect((await service.get(order.ref))?.status).toBe("EXPIRED");
  });
});
