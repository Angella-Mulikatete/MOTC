import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { transition } from "@/core/orders";
import { MsisdnCipher } from "@/server/lib/msisdn-cipher";
import { makeOrder, makeQuote, repositoryContract } from "@/server/orders/order-repository.contract";
import { paymentRecordsContract } from "@/server/payments/payment-records.contract";
import { limitRepositoryContract } from "@/server/limits/limit-repository.contract";
import { findingRepositoryContract } from "@/server/reconciliation/finding-repository.contract";
import { orders } from "../schema";
import { closeTestDb, resetTestDb, testDatabaseUrl, testDb } from "../test-database";
import { DrizzleSettingsRepository } from "./drizzle-admin-repositories";
import { DrizzleFindingRepository } from "./drizzle-finding-repository";
import { DrizzleLimitRepository } from "./drizzle-limit-repository";
import { DrizzleOrderRepository } from "./drizzle-order-repository";
import { DrizzlePaymentRecordRepository } from "./drizzle-payment-record-repository";
import { DrizzleQuoteRepository } from "./drizzle-quote-repository";

const cipher = new MsisdnCipher(randomBytes(32).toString("base64"));

// Runs only when a test database is configured (see .env.example).
describe.skipIf(!testDatabaseUrl)("Postgres (Drizzle)", () => {
  afterAll(closeTestDb);

  const repos = () => ({ orders: new DrizzleOrderRepository(testDb(), cipher), quotes: new DrizzleQuoteRepository(testDb()) });

  repositoryContract("drizzle", async () => {
    await resetTestDb(testDb());
    return repos();
  });

  paymentRecordsContract("drizzle", async () => {
    await resetTestDb(testDb());
    const { orders: orderRepo, quotes } = repos();
    const quote = makeQuote("sell");
    await quotes.save(quote);
    const order = makeOrder(quote);
    await orderRepo.insert(order);
    return { repo: new DrizzlePaymentRecordRepository(testDb()), order };
  });

  findingRepositoryContract("drizzle", async () => {
    await resetTestDb(testDb());
    return new DrizzleFindingRepository(testDb());
  });

  limitRepositoryContract("drizzle", async () => {
    await resetTestDb(testDb());
    return new DrizzleLimitRepository(testDb(), cipher);
  });

  describe("Postgres-specific guarantees", () => {
    beforeEach(() => resetTestDb(testDb()));

    it("updates one trading side without touching the other, and stores the treasury snapshot", async () => {
      const settings = new DrizzleSettingsRepository(testDb());
      expect(await settings.getTrading()).toEqual({ buy: { paused: false }, sell: { paused: false } });

      await settings.setSide("buy", { paused: true, reason: "Float low", by: "system:treasury" }, "system:treasury");
      await settings.setSide("sell", { paused: true, reason: "Hold", by: "ops@motc.ug" }, "admin:ops@motc.ug");
      await settings.setSide("buy", { paused: false }, "system:treasury");
      expect(await settings.getTrading()).toEqual({ buy: { paused: false }, sell: { paused: true, reason: "Hold", by: "ops@motc.ug" } });

      const snapshot = { at: "2026-11-25T10:00:00.000Z", readings: [{ account: "lightning" as const, unit: "sats" as const, balance: 5, min: 10, low: true }] };
      await settings.setTreasury(snapshot);
      expect(await settings.getTreasury()).toEqual(snapshot);
    });

    it("stores phone numbers encrypted, with a searchable hash", async () => {
      const { orders: orderRepo, quotes } = repos();
      const quote = makeQuote();
      await quotes.save(quote);
      const order = makeOrder(quote);
      await orderRepo.insert(order);

      const [raw] = await testDb().select().from(orders).where(eq(orders.ref, order.ref));
      expect(raw.msisdnEnc).not.toContain(order.msisdn);
      expect(raw.msisdnHash).toBe(cipher.hash(order.msisdn));
    });

    it("lets only one of many concurrent claims win a quote", async () => {
      const { quotes } = repos();
      const quote = makeQuote();
      await quotes.save(quote);
      const results = await Promise.all(Array.from({ length: 8 }, () => quotes.claim(quote.id)));
      expect(results.filter(Boolean)).toHaveLength(1);
    });

    it("lets only one of two concurrent transitions from the same version commit", async () => {
      const { orders: orderRepo, quotes } = repos();
      const quote = makeQuote();
      await quotes.save(quote);
      const order = makeOrder(quote);
      await orderRepo.insert(order);

      const funded = transition(order, "FUNDED", new Date());
      const expired = transition(order, "EXPIRED", new Date());
      const results = await Promise.allSettled([
        orderRepo.update(funded, funded.history.at(-1)!),
        orderRepo.update(expired, expired.history.at(-1)!),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);

      const final = await orderRepo.findByRef(order.ref);
      expect(final?.version).toBe(1);
      expect(final?.history).toHaveLength(2); // initial + the single winning transition
    });
  });
});
