import { beforeEach, describe, expect, it } from "vitest";
import type { Side } from "@/core/trade/types";
import { InMemorySettingsRepository } from "@/server/admin/settings-repository";
import { RecordingAlerts } from "@/server/ops/ops-alerts";
import { BREAKER_ACTOR, PayoutFailureBreaker } from "./payout-failure-breaker";

const NOW = Date.parse("2026-11-26T10:00:00Z");
const MIN = 60_000;

/** Failure times per side; the fake repository counts those at or after `since`. */
let failures: Record<Side, number[]>;
let settings: InMemorySettingsRepository;
let alerts: RecordingAlerts;
let breaker: PayoutFailureBreaker;

beforeEach(() => {
  failures = { buy: [], sell: [] };
  settings = new InMemorySettingsRepository();
  alerts = new RecordingAlerts();
  breaker = new PayoutFailureBreaker({
    orders: { countPayoutFailures: async (side, since) => failures[side].filter((t) => t >= since.getTime()).length },
    settings,
    alerts,
    threshold: 3,
    windowMs: 30 * MIN,
    now: () => NOW,
  });
});

describe("PayoutFailureBreaker", () => {
  it("pauses a side once failures in the window reach the threshold", async () => {
    failures.sell = [NOW - 40 * MIN, NOW - 20 * MIN, NOW - 10 * MIN]; // one is outside the window
    failures.buy = [NOW - 5 * MIN];
    expect(await breaker.check()).toEqual({ buy: 1, sell: 2 });
    expect((await settings.getTrading()).sell.paused).toBe(false);

    failures.sell.push(NOW - MIN);
    await breaker.check();
    expect((await settings.getTrading()).sell).toMatchObject({ paused: true, by: BREAKER_ACTOR, reason: "3 payouts failed in the last 30 min" });
    expect((await settings.getTrading()).buy.paused).toBe(false);
    expect(alerts.alerts).toEqual([{ level: "critical", source: "breaker", message: "sell paused: 3 payouts failed in the last 30 min" }]);
  });

  it("only counts failures after the side was last resumed", async () => {
    failures.sell = [NOW - 20 * MIN, NOW - 15 * MIN, NOW - 10 * MIN];
    await settings.setSide("sell", { paused: false, by: "ops@motc.ug", at: new Date(NOW - 5 * MIN).toISOString() }, "admin:ops@motc.ug");
    expect(await breaker.check()).toEqual({ buy: 0, sell: 0 });
    expect((await settings.getTrading()).sell.paused).toBe(false);
  });

  it("leaves an already paused side alone", async () => {
    failures.buy = [NOW - MIN, NOW - MIN, NOW - MIN];
    await settings.setSide("buy", { paused: true, reason: "Manual", by: "ops@motc.ug" }, "admin:ops@motc.ug");
    await breaker.check();
    expect((await settings.getTrading()).buy.by).toBe("ops@motc.ug");
    expect(alerts.alerts).toEqual([]);
  });
});
