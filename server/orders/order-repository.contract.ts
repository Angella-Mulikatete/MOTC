import { beforeEach, describe, expect, it } from "vitest";
import { generateOrderRef, transition, type Order, type Quote } from "@/core/orders";
import type { QuoteRepository } from "@/server/quotes/quote-repository";
import { ConcurrencyError, IdempotencyConflictError, type OrderRepository } from "./order-repository";

export interface RepoPair {
  orders: OrderRepository;
  quotes: QuoteRepository;
}

const iso = (offsetMs = 0) => new Date(Date.UTC(2026, 10, 25, 10) + offsetMs).toISOString();

export const makeQuote = (side: "buy" | "sell" = "buy"): Quote => ({
  id: crypto.randomUUID(),
  side,
  rateUgxPerBtc: 330_000_000,
  feeBps: side === "buy" ? 350 : 450,
  valueUgx: 200_000,
  feeUgx: side === "buy" ? 7_000 : 9_000,
  sats: 60_606,
  youPay: side === "buy" ? { currency: "UGX", value: 207_000 } : { currency: "SATS", value: 60_606 },
  youReceive: side === "buy" ? { currency: "SATS", value: 60_606 } : { currency: "UGX", value: 191_000 },
  createdAt: iso(),
  expiresAt: iso(90_000),
});

export const makeOrder = (quote: Quote): Order => ({
  ref: generateOrderRef(),
  side: quote.side,
  status: "AWAITING_PAYMENT",
  quote,
  network: "mtn",
  msisdn: "256772123456",
  lightningAddress: quote.side === "buy" ? "you@wallet.com" : undefined,
  invoice:
    quote.side === "sell"
      ? { bolt11: "lnbc606060n1ptest", paymentHash: crypto.randomUUID().replace(/-/g, ""), expiresAt: quote.expiresAt }
      : undefined,
  createdAt: iso(),
  updatedAt: iso(),
  history: [{ from: "QUOTED", to: "AWAITING_PAYMENT", at: iso() }],
  version: 0,
});

/** Behaviour every OrderRepository/QuoteRepository implementation must have. */
export function repositoryContract(name: string, setup: () => Promise<RepoPair>) {
  describe(`${name} repositories`, () => {
    let repos: RepoPair;
    beforeEach(async () => {
      repos = await setup();
    });

    const saved = async (side: "buy" | "sell" = "buy", key?: string) => {
      const quote = makeQuote(side);
      await repos.quotes.save(quote);
      const order = makeOrder(quote);
      await repos.orders.insert(order, key);
      return order;
    };

    it("round-trips a quote and claims it exactly once", async () => {
      const quote = makeQuote("sell");
      await repos.quotes.save(quote);
      expect(await repos.quotes.find(quote.id)).toEqual(quote);
      expect(await repos.quotes.claim(quote.id)).toBe(true);
      expect(await repos.quotes.claim(quote.id)).toBe(false);
    });

    it.each(["buy", "sell"] as const)("round-trips a %s order with its quote, invoice and history", async (side) => {
      const order = await saved(side);
      expect(await repos.orders.findByRef(order.ref)).toEqual(order);
    });

    it("returns undefined for unknown refs and keys", async () => {
      expect(await repos.orders.findByRef("MOTC-ZZZZZZ")).toBeUndefined();
      expect(await repos.orders.findRefByIdempotencyKey("nope")).toBeUndefined();
    });

    it("enforces idempotency keys", async () => {
      const order = await saved("buy", "key-1");
      expect(await repos.orders.findRefByIdempotencyKey("key-1")).toBe(order.ref);
      await expect(saved("buy", "key-1")).rejects.toBeInstanceOf(IdempotencyConflictError);
    });

    it("updates with a version check and appends history", async () => {
      const order = await saved();
      const next = transition(order, "FUNDED", new Date(iso(1000)), "collected");
      const updated = await repos.orders.update(next, next.history.at(-1)!);
      expect(updated.version).toBe(1);

      const reread = await repos.orders.findByRef(order.ref);
      expect(reread?.status).toBe("FUNDED");
      expect(reread?.version).toBe(1);
      expect(reread?.history.map((h) => h.to)).toEqual(["AWAITING_PAYMENT", "FUNDED"]);
      expect(reread?.history.at(-1)?.reason).toBe("collected");
    });

    it("rejects an update based on a stale version", async () => {
      const order = await saved();
      const a = transition(order, "FUNDED", new Date(iso(1000)));
      const b = transition(order, "EXPIRED", new Date(iso(1000)));
      await repos.orders.update(a, a.history.at(-1)!);
      await expect(repos.orders.update(b, b.history.at(-1)!)).rejects.toBeInstanceOf(ConcurrencyError);
      expect((await repos.orders.findByRef(order.ref))?.status).toBe("FUNDED");
    });

    it("finds a sell order by its invoice payment hash", async () => {
      const order = await saved("sell");
      expect(await repos.orders.findRefByInvoiceHash(order.invoice!.paymentHash)).toBe(order.ref);
      expect(await repos.orders.findRefByInvoiceHash("unknown")).toBeUndefined();
    });

    it("lists orders by status, staleness and ref search, newest change first", async () => {
      const a = await saved();
      const b = await saved();
      const funded = transition(b, "FUNDED", new Date(iso(5_000)));
      await repos.orders.update(funded, funded.history.at(-1)!);

      expect((await repos.orders.list({})).map((o) => o.ref)).toEqual([b.ref, a.ref]);
      expect((await repos.orders.list({ statuses: ["FUNDED"] })).map((o) => o.ref)).toEqual([b.ref]);
      expect((await repos.orders.list({ updatedBefore: new Date(iso(1_000)) })).map((o) => o.ref)).toEqual([a.ref]);
      expect((await repos.orders.list({ updatedAfter: new Date(iso(1_000)) })).map((o) => o.ref)).toEqual([b.ref]);
      expect((await repos.orders.list({ search: a.ref.slice(-4).toLowerCase() })).map((o) => o.ref)).toEqual([a.ref]);
      expect(await repos.orders.list({ statuses: ["FUNDED"] })).toEqual([
        { ref: b.ref, side: "buy", status: "FUNDED", network: "mtn", valueUgx: 200_000, sats: 60_606, createdAt: b.createdAt, updatedAt: funded.updatedAt },
      ]);
    });

    it("sums a number's counted orders per side for limits, by creation time", async () => {
      const at = (o: Order, createdAt: string, msisdn = o.msisdn): Order => ({ ...o, createdAt, msisdn });
      const insert = async (side: "buy" | "sell", createdAt: string, status?: Order["status"], msisdn?: string) => {
        const quote = makeQuote(side);
        await repos.quotes.save(quote);
        const order = at(makeOrder(quote), createdAt, msisdn);
        await repos.orders.insert(status ? { ...order, status } : order);
      };
      await insert("buy", iso(-3_600_000)); // today
      await insert("buy", iso(-5 * 86_400_000)); // this month
      await insert("buy", iso(-40 * 86_400_000)); // too old
      await insert("buy", iso(-60_000), "EXPIRED"); // never moved money
      await insert("sell", iso(-60_000)); // other side
      await insert("buy", iso(-60_000), undefined, "256700000001"); // other number

      const since = { day: new Date(iso(-86_400_000)), month: new Date(iso(-30 * 86_400_000)) };
      expect(await repos.orders.usage("256772123456", "buy", since)).toEqual({ dayUgx: 200_000, monthUgx: 400_000 });
      expect(await repos.orders.usage("256799999999", "buy", since)).toEqual({ dayUgx: 0, monthUgx: 0 });
    });

    it("sums payouts started since a time, and counts system payout failures", async () => {
      const pay = async (side: "buy" | "sell", payingAt: number, failAt?: number, actor?: string) => {
        let order = await saved(side);
        for (const [to, t] of [["FUNDED", payingAt - 1], ["PAYING_OUT", payingAt]] as const) {
          order = transition(order, to, new Date(iso(t)));
          order = await repos.orders.update(order, order.history.at(-1)!);
        }
        if (failAt !== undefined) {
          order = transition(order, "NEEDS_REVIEW", new Date(iso(failAt)), "payout failed", actor);
          await repos.orders.update(order, order.history.at(-1)!);
        }
      };
      await pay("sell", 10_000, 20_000);
      await pay("sell", 50_000);
      await pay("sell", -3_600_000); // before the window
      await pay("sell", 10_000, 30_000, "system:reconcile"); // not a payout failure by the system
      await pay("buy", 10_000, 20_000);

      expect(await repos.orders.payoutValueSince("sell", new Date(iso(0)))).toBe(600_000);
      expect(await repos.orders.countPayoutFailures("sell", new Date(iso(0)))).toBe(1);
      expect(await repos.orders.countPayoutFailures("sell", new Date(iso(25_000)))).toBe(0);
      expect(await repos.orders.countPayoutFailures("buy", new Date(iso(0)))).toBe(1);
    });

    it("records who made a change", async () => {
      const order = await saved();
      const next = transition(order, "NEEDS_REVIEW", new Date(iso(1000)), "manual check", "admin:ops@motc.ug");
      await repos.orders.update(next, next.history.at(-1)!);
      expect((await repos.orders.findByRef(order.ref))?.history.at(-1)).toMatchObject({ actor: "admin:ops@motc.ug", reason: "manual check" });
    });

    it("persists the preimage set on completion", async () => {
      let order = await saved();
      for (const to of ["FUNDED", "PAYING_OUT", "COMPLETED"] as const) {
        const next = { ...transition(order, to, new Date(iso(1000))), ...(to === "COMPLETED" ? { preimage: "ab".repeat(32) } : {}) };
        order = await repos.orders.update(next, next.history.at(-1)!);
      }
      expect((await repos.orders.findByRef(order.ref))?.preimage).toBe("ab".repeat(32));
    });
  });
}
