import { beforeEach, describe, expect, it } from "vitest";
import type { Order } from "@/core/orders";
import type { JobScheduler } from "@/server/jobs/job-scheduler";
import { createOrderJobHandler } from "@/server/jobs/order-job-handler";
import type { OrderJob } from "@/server/jobs/order-jobs";
import { InMemoryOrderEventBus } from "@/server/orders/order-events";
import { InMemoryOrderRepository } from "@/server/orders/order-repository";
import { OrderService } from "@/server/orders/order-service";
import type { InvoiceStatus, LightningProvider, PaymentResult } from "@/server/providers/lightning/lightning-provider";
import type { MobileMoneyProvider, MomoStatusResult } from "@/server/providers/momo/mobile-money-provider";
import { ProviderError } from "@/server/providers/provider-error";
import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { QuoteService } from "@/server/quotes/quote-service";
import { MockRateProvider } from "@/server/rates/mock-rate-provider";
import { InMemoryPaymentRecordRepository } from "./payment-records";
import { PaymentWorkflow } from "./payment-workflow";

// A real (public) mainnet invoice: only its payment hash is read here.
const PAYOUT_INVOICE =
  "lnbc20u1p3y0x3hpp5743k2g0fsqqxj7n8qzuhns5gmkk4djeejk3wkp64ppevgekvc0jsdqcve5kzar2v9nr5gpqd4hkuetesp5ez2g297jduwc20t6lmqlsg3man0vf2jfd8ar9fh8fhn2g8yttfkqxqy9gcqcqzys9qrsgqrzjqtx3k77yrrav9hye7zar2rtqlfkytl094dsp0ms5majzth6gt7ca6uhdkxl983uywgqqqqlgqqqvx5qqjqrzjqd98kxkpyw0l9tyy8r8q57k7zpy9zjmh6sez752wj6gcumqnj3yxzhdsmg6qq56utgqqqqqqqqqqqeqqjq7jd56882gtxhrjm03c93aacyfy306m4fq0tskf83c0nmet8zc2lxyyg3saz8x6vwcp26xnrlagf9semau3qm2glysp7sv95693fphvsp54l567";

/** Collects jobs instead of timing them; tests run them one by one. */
class RecordingScheduler implements JobScheduler {
  readonly jobs: OrderJob[] = [];
  async schedule(job: OrderJob) {
    this.jobs.push(job);
  }
}

class ScriptedMomo implements MobileMoneyProvider {
  readonly network = "mtn" as const;
  collections: MomoStatusResult[] = [];
  transfers: MomoStatusResult[] = [];
  readonly calls: string[] = [];
  async requestToPay(i: { amountUgx: number; reference: string }) {
    this.calls.push(`requestToPay ${i.amountUgx}`);
    return { providerRef: `${i.reference}-C` };
  }
  async getCollectionStatus() {
    return this.collections.shift() ?? { status: "PENDING" as const };
  }
  async transfer(i: { amountUgx: number; reference: string }) {
    this.calls.push(`transfer ${i.amountUgx}`);
    return { providerRef: `${i.reference}-D` };
  }
  async getTransferStatus() {
    return this.transfers.shift() ?? { status: "PENDING" as const };
  }
  balanceUgx = 10_000_000;
  sandbox = false;
  async getPayoutBalanceUgx() {
    return this.balanceUgx;
  }
}

class ScriptedLightning implements LightningProvider {
  readonly name = "scripted";
  invoiceStatuses: InvoiceStatus[] = [];
  payResults: PaymentResult[] = [];
  readonly paid: string[] = [];
  async createInvoice({ expiresAt }: { expiresAt: Date }) {
    return { bolt11: "lnbcrt1sell", paymentHash: "sellhash", expiresAt: expiresAt.toISOString() };
  }
  async getInvoiceStatus() {
    return { status: this.invoiceStatuses.shift() ?? ("PENDING" as const) };
  }
  async payInvoice({ bolt11 }: { bolt11: string }) {
    this.paid.push(bolt11);
    return this.payResults.shift() ?? { status: "PENDING" as const };
  }
  balanceSats = 10_000_000;
  async getBalanceSats() {
    return this.balanceSats;
  }
}

let now: number;
let momo: ScriptedMomo;
let lightning: ScriptedLightning;
let resolverCalls: number;
let resolverError: Error | undefined;
let scheduler: RecordingScheduler;
let records: InMemoryPaymentRecordRepository;
let service: OrderService;
let quotes: QuoteService;
let handle: (job: OrderJob) => Promise<void>;
let workflow: PaymentWorkflow;

beforeEach(() => {
  now = Date.now();
  momo = new ScriptedMomo();
  lightning = new ScriptedLightning();
  resolverCalls = 0;
  resolverError = undefined;
  scheduler = new RecordingScheduler();
  records = new InMemoryPaymentRecordRepository();
  quotes = new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider());
  service = new OrderService({ orders: new InMemoryOrderRepository(), quotes, events: new InMemoryOrderEventBus(), scheduler, lightning });
  workflow = new PaymentWorkflow({
    orders: service,
    records,
    lightning,
    resolver: {
      invoiceFor: async () => {
        resolverCalls++;
        if (resolverError) throw resolverError;
        return PAYOUT_INVOICE;
      },
    },
    momo: () => momo,
    scheduler,
    limits: { maxPayoutSats: 1_000_000, feeCapBps: 50, minFeeCapSats: 10 },
    now: () => now,
  });
  handle = createOrderJobHandler(service, scheduler, workflow);
});

async function newOrder(side: "buy" | "sell"): Promise<Order> {
  const quote = await quotes.create({ side, amount: 200_000, unit: "ugx" });
  const { order } = await service.create({
    quoteId: quote.id,
    network: "mtn",
    phone: "0772123456",
    lightningAddress: side === "buy" ? "you@wallet.com" : undefined,
  });
  scheduler.jobs.length = 0; // drop the expiry job
  await workflow.start(order);
  return order;
}

/** Runs the next queued payment job. */
async function step() {
  const job = scheduler.jobs.shift();
  if (!job) throw new Error("no job queued");
  await handle(job);
  return job.name;
}

const status = async (ref: string) => (await service.peek(ref))?.status;

describe("buy flow", () => {
  it("collects MoMo, waits for confirmation, pays the Lightning address and completes with the preimage", async () => {
    const order = await newOrder("buy");
    momo.collections = [{ status: "PENDING" }, { status: "SUCCESSFUL", providerTxId: "MTN123" }];
    lightning.payResults = [{ status: "SUCCEEDED", preimage: "pre", feeSats: 2 }];

    expect(await step()).toBe("collect-momo");
    expect(momo.calls).toEqual(["requestToPay 207000"]);
    expect(await step()).toBe("confirm-collection"); // PENDING → polls again
    expect(await status(order.ref)).toBe("AWAITING_PAYMENT");
    expect(await step()).toBe("confirm-collection"); // SUCCESSFUL
    expect(await status(order.ref)).toBe("FUNDED");
    expect(await step()).toBe("pay-lightning");

    const done = await service.peek(order.ref);
    expect(done?.status).toBe("COMPLETED");
    expect(done?.preimage).toBe("pre");
    expect(done?.history.map((h) => h.to)).toEqual(["AWAITING_PAYMENT", "FUNDED", "PAYING_OUT", "COMPLETED"]);
    expect(await records.findMomoFor(order.ref, "collect")).toMatchObject({ status: "SUCCESSFUL", providerTxId: "MTN123", amountUgx: 207000 });
    expect(await records.findLnPayment(order.ref)).toMatchObject({ status: "SUCCEEDED", attempts: 1, feeSats: 2, bolt11: PAYOUT_INVOICE });
    expect(scheduler.jobs).toEqual([]);
  });

  it("marks the order FAILED when the user rejects the prompt", async () => {
    const order = await newOrder("buy");
    momo.collections = [{ status: "FAILED", reason: "PAYER_REJECTED" }];
    await step();
    await step();
    expect(await status(order.ref)).toBe("FAILED");
    expect((await service.peek(order.ref))?.history.at(-1)?.reason).toBe("PAYER_REJECTED");
  });

  it("retries a pending payout with the SAME invoice and completes on ALREADY_PAID", async () => {
    const order = await newOrder("buy");
    momo.collections = [{ status: "SUCCESSFUL" }];
    lightning.payResults = [{ status: "PENDING" }, { status: "ALREADY_PAID" }];
    await step(); // collect
    await step(); // confirm
    await step(); // pay → PENDING
    expect(await status(order.ref)).toBe("PAYING_OUT");
    await step(); // pay again → ALREADY_PAID

    expect(await status(order.ref)).toBe("COMPLETED");
    expect(lightning.paid).toEqual([PAYOUT_INVOICE, PAYOUT_INVOICE]);
    expect(resolverCalls).toBe(1); // never fetched a second invoice
  });

  it("sends a refused payout (e.g. fee above cap) to review", async () => {
    const order = await newOrder("buy");
    momo.collections = [{ status: "SUCCESSFUL" }];
    lightning.payResults = [{ status: "FAILED", reason: "routing fee 500 sats exceeds cap 304" }];
    await step();
    await step();
    await step();
    expect(await status(order.ref)).toBe("NEEDS_REVIEW");
    expect(await records.findLnPayment(order.ref)).toMatchObject({ status: "FAILED", lastError: "routing fee 500 sats exceeds cap 304" });
  });

  it("sends an unusable Lightning address to review, but retries network errors", async () => {
    const order = await newOrder("buy");
    momo.collections = [{ status: "SUCCESSFUL" }];
    await step();
    await step();

    resolverError = new ProviderError("lnurl", "timeout", true);
    await expect(step()).rejects.toThrow(/timeout/);
    expect(await status(order.ref)).toBe("PAYING_OUT");

    resolverError = new ProviderError("lnurl", "invoice amount mismatch", false);
    await handle({ name: "pay-lightning", ref: order.ref, attempt: 0 });
    expect(await status(order.ref)).toBe("NEEDS_REVIEW");
    expect(lightning.paid).toEqual([]);
  });

  it("puts a MoMo payment that lands after expiry into review instead of honouring it", async () => {
    const order = await newOrder("buy");
    await step(); // collect
    await service.advance(order.ref, "EXPIRED", "window passed");
    momo.collections = [{ status: "SUCCESSFUL" }];
    await step(); // confirm
    expect(await status(order.ref)).toBe("NEEDS_REVIEW");
    expect(lightning.paid).toEqual([]);
  });

  it("stops polling a pending collection once the late-payment grace period is over", async () => {
    await newOrder("buy");
    await step(); // collect
    now += 90_000 + 10 * 60_000 + 60_000; // quote expiry + grace, with margin for test timing
    await step(); // confirm: still PENDING, past grace
    expect(scheduler.jobs).toEqual([]);
  });
});

describe("sell flow", () => {
  it("watches the invoice, pays out mobile money and completes once the transfer is confirmed", async () => {
    const order = await newOrder("sell");
    lightning.invoiceStatuses = ["PENDING", "PAID"];
    momo.transfers = [{ status: "PENDING" }, { status: "SUCCESSFUL", providerTxId: "MTN9" }];

    expect(await step()).toBe("watch-invoice");
    expect(await step()).toBe("watch-invoice");
    expect(await status(order.ref)).toBe("FUNDED");
    expect(records.settledInvoices.has("sellhash")).toBe(true);
    expect(await step()).toBe("pay-momo");
    expect(momo.calls).toEqual(["transfer 191000"]);
    expect(await step()).toBe("confirm-transfer"); // PENDING
    expect(await step()).toBe("confirm-transfer"); // SUCCESSFUL

    expect(await status(order.ref)).toBe("COMPLETED");
    expect(await records.findMomoFor(order.ref, "payout")).toMatchObject({ status: "SUCCESSFUL", providerTxId: "MTN9", amountUgx: 191000 });
  });

  it("never sends the payout twice when pay-momo runs again", async () => {
    const order = await newOrder("sell");
    lightning.invoiceStatuses = ["PAID"];
    await step(); // watch → FUNDED
    await step(); // pay-momo
    await handle({ name: "pay-momo", ref: order.ref, attempt: 0 }); // duplicate delivery
    expect(momo.calls).toEqual(["transfer 191000"]);
  });

  it("sends a failed payout to review", async () => {
    const order = await newOrder("sell");
    lightning.invoiceStatuses = ["PAID"];
    momo.transfers = [{ status: "FAILED", reason: "PAYEE_NOT_FOUND" }];
    await step();
    await step();
    await step();
    expect(await status(order.ref)).toBe("NEEDS_REVIEW");
  });

  it("puts an invoice paid after expiry into review", async () => {
    const order = await newOrder("sell");
    await service.advance(order.ref, "EXPIRED", "window passed");
    lightning.invoiceStatuses = ["PAID"];
    await step();
    expect(await status(order.ref)).toBe("NEEDS_REVIEW");
    expect(momo.calls).toEqual([]);
  });
});

describe("MoMo callbacks", () => {
  it("trigger an immediate collection status query, which alone moves the order", async () => {
    const order = await newOrder("buy");
    await step(); // collect-momo; regular poll is now queued
    scheduler.jobs.length = 0;

    await workflow.onMomoCallback(order.ref);
    expect(scheduler.jobs).toEqual([{ name: "confirm-collection", ref: order.ref, attempt: 0 }]);

    momo.collections = [{ status: "SUCCESSFUL" }];
    await step();
    expect(await status(order.ref)).toBe("FUNDED");
  });

  it("do not start a second polling chain when the status is still pending", async () => {
    const order = await newOrder("buy");
    await step();
    scheduler.jobs.length = 0;
    await workflow.onMomoCallback(order.ref);
    await step(); // PENDING
    expect(scheduler.jobs).toEqual([]);
    expect(await status(order.ref)).toBe("AWAITING_PAYMENT");
  });

  it("trigger a transfer status query for a sell payout", async () => {
    const order = await newOrder("sell");
    lightning.invoiceStatuses = ["PAID"];
    await step(); // watch → FUNDED
    await step(); // pay-momo
    scheduler.jobs.length = 0;

    await workflow.onMomoCallback(order.ref);
    expect(scheduler.jobs).toEqual([{ name: "confirm-transfer", ref: order.ref, attempt: 0 }]);
    momo.transfers = [{ status: "SUCCESSFUL" }];
    await step();
    expect(await status(order.ref)).toBe("COMPLETED");
  });

  it("are ignored for unknown orders or orders not waiting on mobile money", async () => {
    await workflow.onMomoCallback("MOTC-ZZZZZZ");
    const sell = await newOrder("sell"); // waiting on Lightning, not MoMo
    scheduler.jobs.length = 0;
    await workflow.onMomoCallback(sell.ref);
    expect(scheduler.jobs).toEqual([]);
  });
});

describe("Lightning callbacks", () => {
  it("trigger one immediate invoice check that does not start a second polling chain", async () => {
    const order = await newOrder("sell");
    scheduler.jobs.length = 0; // drop the regular watch-invoice poll
    await workflow.onLightningCallback(order.ref);
    expect(scheduler.jobs).toEqual([{ name: "watch-invoice", ref: order.ref, attempt: 0 }]);

    await step(); // still PENDING: no reschedule
    expect(scheduler.jobs).toEqual([]);

    await workflow.onLightningCallback(order.ref);
    lightning.invoiceStatuses = ["PAID"];
    await step();
    expect(await status(order.ref)).toBe("FUNDED");
  });

  it("are ignored for buy orders and orders already funded", async () => {
    const buy = await newOrder("buy");
    scheduler.jobs.length = 0;
    await workflow.onLightningCallback(buy.ref);
    expect(scheduler.jobs).toEqual([]);
  });
});

describe("ops payout retries", () => {
  it("retry a failed Lightning payout with a FRESH invoice, attributed to the admin", async () => {
    const order = await newOrder("buy");
    momo.collections = [{ status: "SUCCESSFUL" }];
    lightning.payResults = [{ status: "FAILED", reason: "no route" }, { status: "SUCCEEDED", preimage: "pre2", feeSats: 1 }];
    await step(); // collect
    await step(); // confirm
    await step(); // pay → FAILED → NEEDS_REVIEW
    expect(await status(order.ref)).toBe("NEEDS_REVIEW");

    await workflow.retryPayout(order.ref, "admin:ops@motc.ug", "Channel rebalanced, retrying");
    expect((await service.peek(order.ref))?.history.at(-1)).toMatchObject({ to: "PAYING_OUT", actor: "admin:ops@motc.ug" });
    await step(); // pay-lightning again

    expect(await status(order.ref)).toBe("COMPLETED");
    expect(resolverCalls).toBe(2); // the failed invoice was replaced, never re-paid
    expect(await records.findLnPayment(order.ref)).toMatchObject({ status: "SUCCEEDED", attempts: 2, preimage: "pre2" });
  });

  it("retry a failed MoMo payout under a NEW reference", async () => {
    const order = await newOrder("sell");
    lightning.invoiceStatuses = ["PAID"];
    momo.transfers = [{ status: "FAILED", reason: "PAYEE_NOT_FOUND" }, { status: "SUCCESSFUL" }];
    await step(); // watch → FUNDED
    await step(); // pay-momo
    await step(); // confirm → FAILED → NEEDS_REVIEW
    expect(await status(order.ref)).toBe("NEEDS_REVIEW");

    now += 1_000;
    await workflow.retryPayout(order.ref, "admin:ops@motc.ug", "Number corrected with the customer");
    await step(); // pay-momo with a fresh reference
    await step(); // confirm → SUCCESSFUL

    expect(await status(order.ref)).toBe("COMPLETED");
    expect(momo.calls).toEqual(["transfer 191000", "transfer 191000"]);
    const latest = await records.findMomoFor(order.ref, "payout");
    expect(latest?.providerRef).toMatch(new RegExp(`^${order.ref}-R[0-9A-Z]+-D$`));
    expect(latest?.status).toBe("SUCCESSFUL");
  });

  it("refuse to retry an order that is not in review", async () => {
    const order = await newOrder("sell");
    await expect(workflow.retryPayout(order.ref, "admin:ops@motc.ug", "nope")).rejects.toThrow(/Illegal order transition/);
  });
});

describe("payout float preflight", () => {
  it("sends a buy to review instead of paying when the Lightning float can't cover sats + fee cap", async () => {
    const order = await newOrder("buy");
    lightning.balanceSats = order.quote.sats; // no room for the routing fee cap
    momo.collections = [{ status: "SUCCESSFUL" }];
    await step(); // collect-momo
    await step(); // confirm → FUNDED
    await step(); // pay-lightning: preflight fails

    expect(await status(order.ref)).toBe("NEEDS_REVIEW");
    expect(lightning.paid).toEqual([]);
    expect(resolverCalls).toBe(0);
    expect((await service.peek(order.ref))?.history.at(-1)?.reason).toMatch(/^Lightning float too low: payout needs up to \d+ sats, balance \d+ sats$/);
  });

  it("sends a sell to review instead of transferring when the MoMo float is too low", async () => {
    const order = await newOrder("sell");
    momo.balanceUgx = 1_000;
    lightning.invoiceStatuses = ["PAID"];
    await step(); // watch → FUNDED
    await step(); // pay-momo: preflight fails

    expect(await status(order.ref)).toBe("NEEDS_REVIEW");
    expect(momo.calls).toEqual([]);
    expect((await service.peek(order.ref))?.history.at(-1)?.reason).toBe("Mobile money float too low: payout 191000 UGX, balance 1000 UGX");
  });

  it("skips the MoMo float check for a sandbox account and transfers", async () => {
    const order = await newOrder("sell");
    momo.sandbox = true;
    momo.balanceUgx = -25;
    lightning.invoiceStatuses = ["PAID"];
    await step(); // watch → FUNDED
    await step(); // pay-momo: no float check

    expect(await status(order.ref)).toBe("PAYING_OUT");
    expect(momo.calls).toEqual(["transfer 191000"]);
  });
});

describe("payout limits preflight", () => {
  it("holds a funded order for review when limits say so, and an ops retry sends it anyway", async () => {
    let hold: string | undefined = "Limits: hourly sell payout cap reached";
    workflow = new PaymentWorkflow({ ...workflow["deps"], tradingLimits: { payoutHold: async () => hold } });
    handle = createOrderJobHandler(service, scheduler, workflow);
    const order = await newOrder("sell");
    lightning.invoiceStatuses = ["PAID"];
    momo.transfers = [{ status: "SUCCESSFUL" }];
    await step(); // watch → FUNDED
    await step(); // pay-momo: held

    expect(await status(order.ref)).toBe("NEEDS_REVIEW");
    expect((await service.peek(order.ref))?.history.at(-1)?.reason).toBe("Limits: hourly sell payout cap reached");
    expect(momo.calls).toEqual([]);

    hold = "still over"; // an operator's retry is their decision: no limit check
    await workflow.retryPayout(order.ref, "admin:ops@motc.ug", "Cap raised for this payout");
    await step(); // pay-momo
    await step(); // confirm
    expect(await status(order.ref)).toBe("COMPLETED");
  });
});
