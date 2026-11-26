import { describe, expect, it } from "vitest";
import { InMemoryOrderEventBus } from "@/server/orders/order-events";
import { InMemoryOrderRepository } from "@/server/orders/order-repository";
import { makeOrder, makeQuote } from "@/server/orders/order-repository.contract";
import { OrderService } from "@/server/orders/order-service";
import { MockLightningProvider } from "@/server/providers/lightning/mock-lightning-provider";
import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { QuoteService } from "@/server/quotes/quote-service";
import { MockRateProvider } from "@/server/rates/mock-rate-provider";
import { AdminActions } from "./admin-actions";
import type { AdminUser } from "./admin-user-repository";
import { DEFAULT_LIMITS } from "@/core/limits";
import { InMemoryLimitRepository } from "@/server/limits/limit-repository";
import { LimitService } from "@/server/limits/limit-service";
import { InMemoryFindingRepository } from "@/server/reconciliation/finding-repository";
import { InMemorySettingsRepository } from "./settings-repository";

const admin = (role: AdminUser["role"]): AdminUser => ({
  id: "a1",
  email: "ops@motc.ug",
  name: "Ops",
  role,
  passwordHash: "",
  totpSecretEnc: "",
  active: true,
  failedLogins: 0,
});

async function setup() {
  const repo = new InMemoryOrderRepository();
  const orders = new OrderService({
    orders: repo,
    quotes: new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider()),
    events: new InMemoryOrderEventBus(),
    scheduler: { schedule: async () => {} },
    lightning: new MockLightningProvider(),
  });
  const order = { ...makeOrder(makeQuote()), status: "NEEDS_REVIEW" as const };
  await repo.insert(order);
  const retried: string[] = [];
  const settings = new InMemorySettingsRepository();
  const findings = new InMemoryFindingRepository();
  const limits = new InMemoryLimitRepository();
  const limitService = new LimitService({ limits, orders: repo });
  const actions = new AdminActions({ orders, settings, findings, limits, limitService, workflow: { retryPayout: async (ref) => void retried.push(ref) } });
  return { actions, orders, order, retried, settings, findings, limits };
}

describe("AdminActions", () => {
  it("lets an operator close a reviewed order, recording who and why", async () => {
    const { actions, orders, order } = await setup();
    await actions.markRefunded(admin("operator"), order.ref, "Refunded 207,000 UGX to the customer's MTN number");
    const saved = await orders.peek(order.ref);
    expect(saved?.status).toBe("REFUNDED");
    expect(saved?.history.at(-1)).toMatchObject({ actor: "admin:ops@motc.ug", reason: "Refunded 207,000 UGX to the customer's MTN number" });
  });

  it("refuses viewers and missing reasons", async () => {
    const { actions, order, retried } = await setup();
    await expect(actions.markFailed(admin("viewer"), order.ref, "Customer cancelled")).rejects.toMatchObject({ status: 403 });
    await expect(actions.retryPayout(admin("operator"), order.ref, "  ok ")).rejects.toMatchObject({ status: 422 });
    expect(retried).toEqual([]);
  });

  it("pauses and resumes one side of trading", async () => {
    const { actions, settings } = await setup();
    await actions.setTradingPaused(admin("operator"), "buy", true, "MoMo float low");
    expect(await settings.getTrading()).toMatchObject({ buy: { paused: true, reason: "MoMo float low", by: "ops@motc.ug" }, sell: { paused: false } });
    await actions.setTradingPaused(admin("operator"), "buy", false, "Float topped up");
    expect((await settings.getTrading()).buy.paused).toBe(false);
  });

  it("resolves a reconciliation finding once, recording the operator and reason", async () => {
    const { actions, findings } = await setup();
    await findings.record({ orderRef: "MOTC-AAA222", side: "buy", kind: "paid_not_progressed", detail: "x" }, new Date());
    const [{ id }] = await findings.list({ open: true });

    await expect(actions.resolveFinding(admin("viewer"), id, "Refunded by MTN")).rejects.toMatchObject({ status: 403 });
    await actions.resolveFinding(admin("operator"), id, "  Refunded by MTN  ");
    expect(findings.findings[0]).toMatchObject({ resolvedBy: "admin:ops@motc.ug", resolution: "Refunded by MTN" });
    await expect(actions.resolveFinding(admin("operator"), id, "Refunded by MTN")).rejects.toMatchObject({ status: 404 });
  });

  it("sets global limits only when they are consistent", async () => {
    const { actions, limits } = await setup();
    await expect(actions.setGlobalLimits(admin("operator"), "buy", { ...DEFAULT_LIMITS.buy, minUgx: 5_000_000 }, "Raise minimum")).rejects.toMatchObject({ status: 422 });
    await expect(actions.setGlobalLimits(admin("operator"), "buy", { ...DEFAULT_LIMITS.buy, hourlyPayoutMaxUgx: 1_000 }, "Tiny cap")).rejects.toMatchObject({
      message: "The hourly payout cap can't be below the per-trade maximum",
    });
    await expect(actions.setGlobalLimits(admin("viewer"), "buy", DEFAULT_LIMITS.buy, "Launch limits")).rejects.toMatchObject({ status: 403 });

    await actions.setGlobalLimits(admin("operator"), "buy", { ...DEFAULT_LIMITS.buy, maxUgx: 3_000_000 }, "Launch limits");
    expect(await limits.getGlobal("buy")).toMatchObject({ maxUgx: 3_000_000, reason: "Launch limits", updatedBy: "admin:ops@motc.ug" });
  });

  it("sets, validates and removes per-number overrides", async () => {
    const { actions, limits } = await setup();
    await expect(actions.setLimitOverride(admin("operator"), "12345", "buy", { maxUgx: 0 }, "Block number")).rejects.toMatchObject({ message: "Enter a valid Ugandan phone number" });
    await expect(actions.setLimitOverride(admin("operator"), "0772 123 456", "buy", {}, "Nothing")).rejects.toMatchObject({ message: "Set at least one limit" });
    await expect(actions.setLimitOverride(admin("operator"), "0772 123 456", "buy", { maxUgx: 9_000_000 }, "Trusted trader")).rejects.toMatchObject({
      message: "With the global limits: per-trade maximum can't be above the daily maximum",
    });

    await actions.setLimitOverride(admin("operator"), "0772 123 456", "buy", { minUgx: 0, maxUgx: 0 }, "Suspected fraud");
    const [override] = await limits.listOverrides();
    expect(override).toMatchObject({ side: "buy", msisdnMasked: "07•• ••• 456", limits: { minUgx: 0, maxUgx: 0 }, reason: "Suspected fraud" });
    expect(await limits.getOverride("256772123456", "buy")).toEqual({ minUgx: 0, maxUgx: 0 });

    await actions.removeLimitOverride(admin("operator"), override.id, "Cleared by compliance");
    await expect(actions.removeLimitOverride(admin("operator"), override.id, "Cleared by compliance")).rejects.toMatchObject({ status: 404 });
  });
});
