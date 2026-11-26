import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_LIMITS } from "@/core/limits";
import type { Order } from "@/core/orders";
import { makeOrder, makeQuote } from "@/server/orders/order-repository.contract";
import { InMemoryLimitRepository } from "./limit-repository";
import { LimitService } from "./limit-service";

let repo: InMemoryLimitRepository;
let used: { dayUgx: number; monthUgx: number };
let paidThisHour: number;
let service: LimitService;
const audit = { reason: "test", updatedBy: "admin:ops@motc.ug" };

beforeEach(() => {
  repo = new InMemoryLimitRepository();
  used = { dayUgx: 0, monthUgx: 0 };
  paidThisHour = 0;
  service = new LimitService({ limits: repo, orders: { usage: async () => used, payoutValueSince: async () => paidThisHour } });
});

const order = (valueUgx: number): Order => {
  const quote = makeQuote("sell");
  return makeOrder({ ...quote, valueUgx });
};

describe("LimitService", () => {
  it("uses the defaults until ops set global limits", async () => {
    expect(await service.global("buy")).toEqual(DEFAULT_LIMITS.buy);
    await repo.setGlobal("buy", { ...DEFAULT_LIMITS.buy, minUgx: 20_000 }, audit);
    await expect(service.checkQuote("buy", 10_000)).rejects.toMatchObject({ status: 422, message: "The minimum trade is 20,000 UGX." });
    await expect(service.checkQuote("sell", 10_000)).resolves.toBeUndefined();
  });

  it("checks an order against the number's override and its daily total", async () => {
    await repo.setOverride("256772123456", "07•• ••• 456", "buy", { maxUgx: 4_000_000, dailyMaxUgx: 8_000_000 }, audit);
    await expect(service.checkOrder("buy", "256772123456", 3_000_000)).resolves.toBeUndefined();
    await expect(service.checkOrder("buy", "256700000000", 3_000_000)).rejects.toMatchObject({ message: "The maximum per trade is 2,000,000 UGX." });

    used = { dayUgx: 6_000_000, monthUgx: 6_000_000 };
    await expect(service.checkOrder("buy", "256772123456", 3_000_000)).rejects.toMatchObject({ status: 422, message: expect.stringMatching(/daily limit of 8,000,000 UGX \(2,000,000 UGX left today\)/) });
  });

  it("holds a payout over the number's current maximum or the hourly desk cap", async () => {
    expect(await service.payoutHold(order(1_000_000))).toBeUndefined();

    await repo.setOverride("256772123456", "07•• ••• 456", "sell", { maxUgx: 500_000 }, audit);
    expect(await service.payoutHold(order(1_000_000))).toBe("Limits: 1,000,000 UGX is above this number's per-trade maximum of 500,000 UGX");

    await repo.setOverride("256772123456", "07•• ••• 456", "sell", {}, audit);
    paidThisHour = 9_500_000;
    expect(await service.payoutHold(order(1_000_000))).toBe("Limits: hourly sell payout cap reached (9,500,000 of 10,000,000 UGX paid out in the last hour)");
  });
});
