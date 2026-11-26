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
  const actions = new AdminActions({ orders, settings, findings, workflow: { retryPayout: async (ref) => void retried.push(ref) } });
  return { actions, orders, order, retried, settings, findings };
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
});
