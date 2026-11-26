import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { InProcessScheduler } from "@/server/jobs/in-process-scheduler";
import { createOrderJobHandler } from "@/server/jobs/order-job-handler";
import type { OrderJob } from "@/server/jobs/order-jobs";
import { InMemoryOrderEventBus } from "@/server/orders/order-events";
import { InMemoryOrderRepository } from "@/server/orders/order-repository";
import { OrderService } from "@/server/orders/order-service";
import { GuardedLightningProvider } from "@/server/providers/lightning/guarded-lightning-provider";
import { LightningAddressResolver } from "@/server/providers/lightning/lightning-address";
import { LndClient } from "@/server/providers/lightning/lnd/lnd-client";
import { LndLightningProvider } from "@/server/providers/lightning/lnd/lnd-lightning-provider";
import type { MobileMoneyProvider } from "@/server/providers/momo/mobile-money-provider";
import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { QuoteService } from "@/server/quotes/quote-service";
import { MockRateProvider } from "@/server/rates/mock-rate-provider";
import { InMemoryPaymentRecordRepository } from "./payment-records";
import { PaymentWorkflow } from "./payment-workflow";

// Full money flow on Polar regtest (bun run polar:setup): alice = desk, bob = the user's wallet.
// Lightning is real on both sides; mobile money is a scripted stand-in that always confirms.
const configured = !!process.env.TEST_LND_REST_URL && !!process.env.TEST_LND_PAYER_REST_URL;

const client = (prefix: string) =>
  new LndClient({
    restUrl: process.env[`${prefix}_REST_URL`]!,
    macaroonHex: process.env[`${prefix}_MACAROON_HEX`]!,
    tlsCertPem: readFileSync(process.env[`${prefix}_TLS_CERT_PATH`]!, "utf8"),
  });

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest();

/** Confirms every mobile money request immediately. */
const confirmingMomo: MobileMoneyProvider = {
  network: "mtn",
  requestToPay: async ({ reference }) => ({ providerRef: `${reference}-C` }),
  getCollectionStatus: async () => ({ status: "SUCCESSFUL" }),
  transfer: async ({ reference }) => ({ providerRef: `${reference}-D` }),
  getTransferStatus: async () => ({ status: "SUCCESSFUL" }),
  getPayoutBalanceUgx: async () => 10_000_000,
};

/** Minimal LNURL-pay server (LUD-06/16) issuing bob's invoices with the metadata hash. */
function startLnurlServer(bob: LndClient): Promise<Server> {
  const metadata = JSON.stringify([["text/plain", "Pay bob on regtest"]]);
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://localhost");
    const port = (server.address() as AddressInfo).port;
    res.setHeader("Content-Type", "application/json");
    if (url.pathname === "/.well-known/lnurlp/bob") {
      res.end(JSON.stringify({ tag: "payRequest", callback: `http://localhost:${port}/cb`, minSendable: 1_000, maxSendable: 100_000_000_000, metadata }));
    } else if (url.pathname === "/cb") {
      const invoice = await bob.call<{ payment_request: string }>("POST", "/v1/invoices", {
        value_msat: url.searchParams.get("amount"),
        description_hash: sha256(metadata).toString("base64"),
      });
      res.end(JSON.stringify({ pr: invoice.payment_request, routes: [] }));
    } else {
      res.statusCode = 404;
      res.end(JSON.stringify({ status: "ERROR", reason: "not found" }));
    }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function until<T>(read: () => Promise<T>, done: (v: T) => boolean, timeoutMs = 150_000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = await read();
    if (done(value)) return value;
    if (Date.now() - start > timeoutMs) throw new Error(`timed out; last value: ${JSON.stringify(value)}`);
    await new Promise((r) => setTimeout(r, 1_000));
  }
}

describe.skipIf(!configured)("PaymentWorkflow on Polar regtest", () => {
  let lnurl: Server;
  let service: OrderService;
  let quotes: QuoteService;
  let records: InMemoryPaymentRecordRepository;
  let workflow: PaymentWorkflow;
  const bob = configured ? client("TEST_LND_PAYER") : (undefined as never);
  const bobWallet = configured ? new LndLightningProvider(bob) : (undefined as never);

  beforeAll(async () => {
    lnurl = await startLnurlServer(bob);
    const desk = new GuardedLightningProvider(new LndLightningProvider(client("TEST_LND")), {
      maxPayoutSats: 100_000,
      feeCapBps: 50,
      minFeeCapSats: 10,
    });
    let handle: (job: OrderJob) => Promise<void> = async () => {};
    const scheduler = new InProcessScheduler((job) => handle(job));
    quotes = new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider());
    records = new InMemoryPaymentRecordRepository();
    service = new OrderService({ orders: new InMemoryOrderRepository(), quotes, events: new InMemoryOrderEventBus(), scheduler, lightning: desk });
    workflow = new PaymentWorkflow({
      orders: service,
      records,
      lightning: desk,
      resolver: new LightningAddressResolver("bcrt", true),
      momo: () => confirmingMomo,
      scheduler,
      limits: { maxPayoutSats: 100_000, feeCapBps: 50, minFeeCapSats: 10 },
      timing: { pollMs: 1_000, lateGraceMs: 60_000, maxPayoutPolls: 30 },
    });
    handle = createOrderJobHandler(service, scheduler, workflow);
  });

  afterAll(() => new Promise<void>((r) => (lnurl ? lnurl.close(() => r()) : r())));

  it(
    "buy: confirms MoMo, resolves the user's Lightning address and pays it over regtest",
    async () => {
      const port = (lnurl.address() as AddressInfo).port;
      const quote = await quotes.create({ side: "buy", amount: 3_300, unit: "ugx" }); // 1,000 sats
      const { order } = await service.create({ quoteId: quote.id, network: "mtn", phone: "0772123456", lightningAddress: `bob@localhost:${port}` });
      await workflow.start(order);

      const done = await until(() => service.peek(order.ref), (o) => !!o && ["COMPLETED", "NEEDS_REVIEW", "FAILED"].includes(o.status));
      expect(done?.history.at(-1)?.reason).toBe("Lightning payment settled");
      expect(done?.status).toBe("COMPLETED");

      const payout = await records.findLnPayment(order.ref);
      expect(payout).toMatchObject({ status: "SUCCEEDED", amountSats: 1_000 });
      expect(sha256(Buffer.from(done!.preimage!, "hex")).toString("hex")).toBe(payout!.paymentHash);
      expect((await bobWallet.getInvoiceStatus(payout!.paymentHash)).status).toBe("PAID");
    },
    200_000,
  );

  it(
    "sell: detects the user's payment of the order invoice, then pays out mobile money",
    async () => {
      const quote = await quotes.create({ side: "sell", amount: 6_600, unit: "ugx" }); // 2,000 sats
      const { order } = await service.create({ quoteId: quote.id, network: "mtn", phone: "0772123456" });
      await workflow.start(order);
      expect(order.invoice?.bolt11).toMatch(/^lnbcrt/);

      const paid = await bobWallet.payInvoice({ bolt11: order.invoice!.bolt11, maxFeeSats: 10 });
      expect(paid.status).toBe("SUCCEEDED");

      const done = await until(() => service.peek(order.ref), (o) => !!o && ["COMPLETED", "NEEDS_REVIEW", "FAILED"].includes(o.status));
      expect(done?.status).toBe("COMPLETED");
      expect(done?.history.map((h) => h.to)).toEqual(["AWAITING_PAYMENT", "FUNDED", "PAYING_OUT", "COMPLETED"]);
      expect(records.settledInvoices.has(order.invoice!.paymentHash)).toBe(true);
      expect(await records.findMomoFor(order.ref, "payout")).toMatchObject({ status: "SUCCESSFUL", amountUgx: order.quote.youReceive.value });
    },
    200_000,
  );
});
