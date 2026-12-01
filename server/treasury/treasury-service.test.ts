import { beforeEach, describe, expect, it } from "vitest";
import type { Network } from "@/core/trade/types";
import { InMemorySettingsRepository } from "@/server/admin/settings-repository";
import { RecordingAlerts } from "@/server/ops/ops-alerts";
import { TREASURY_ACTOR, TreasuryService } from "./treasury-service";

let lightningSats: number | Error;
let momoUgx: Record<Network, number | Error>;
let sandbox: Network[];
let settings: InMemorySettingsRepository;
let alerts: RecordingAlerts;
let treasury: TreasuryService;

const value = (v: number | Error) => (v instanceof Error ? Promise.reject(v) : Promise.resolve(v));

beforeEach(() => {
  lightningSats = 500_000;
  momoUgx = { mtn: 5_000_000, airtel: 5_000_000 };
  sandbox = [];
  settings = new InMemorySettingsRepository();
  alerts = new RecordingAlerts();
  treasury = new TreasuryService({
    lightning: { getBalanceSats: () => value(lightningSats) },
    momo: (n) => ({ getPayoutBalanceUgx: () => value(momoUgx[n]), sandbox: sandbox.includes(n) }),
    networks: ["mtn", "airtel"],
    settings,
    alerts,
    thresholds: { minLightningSats: 200_000, minMomoUgx: 1_000_000 },
    now: () => Date.parse("2026-11-25T10:00:00Z"),
  });
});

describe("TreasuryService", () => {
  it("stores every float reading for the console and leaves trading open when all are healthy", async () => {
    await treasury.check();
    expect(await settings.getTreasury()).toEqual({
      at: "2026-11-25T10:00:00.000Z",
      readings: [
        { account: "lightning", unit: "sats", balance: 500_000, min: 200_000, low: false },
        { account: "mtn", unit: "ugx", balance: 5_000_000, min: 1_000_000, low: false },
        { account: "airtel", unit: "ugx", balance: 5_000_000, min: 1_000_000, low: false },
      ],
    });
    expect((await settings.getTrading()).buy.paused).toBe(false);
    expect(alerts.alerts).toEqual([]);
  });

  it("pauses buying when the Lightning float is low, and selling when a MoMo float is low", async () => {
    lightningSats = 150_000;
    momoUgx.airtel = 400_000;
    await treasury.check();

    const trading = await settings.getTrading();
    expect(trading.buy).toMatchObject({ paused: true, by: TREASURY_ACTOR, reason: "Lightning float low: 150,000 sats (minimum 200,000 sats)" });
    expect(trading.sell).toMatchObject({ paused: true, by: TREASURY_ACTOR, reason: "AIRTEL float low: 400,000 UGX (minimum 1,000,000 UGX)" });
    expect(alerts.alerts.map((a) => a.level)).toEqual(["critical", "critical"]);
  });

  it("resumes a side it paused once the float recovers", async () => {
    lightningSats = 150_000;
    await treasury.check();
    lightningSats = 300_000;
    await treasury.check();

    expect((await settings.getTrading()).buy).toEqual({ paused: false, by: TREASURY_ACTOR, at: "2026-11-25T10:00:00.000Z" });
    expect(alerts.alerts.at(-1)).toMatchObject({ level: "info", message: "buy resumed: float back above minimum" });
  });

  it("never lifts a pause an operator made", async () => {
    await settings.setSide("sell", { paused: true, reason: "Compliance hold", by: "ops@motc.ug" }, "admin:ops@motc.ug");
    await treasury.check();
    expect((await settings.getTrading()).sell).toMatchObject({ paused: true, by: "ops@motc.ug" });
  });

  it("does not pause or resume on a balance it couldn't read", async () => {
    momoUgx.mtn = new Error("[mtn] HTTP 503");
    await treasury.check();
    expect((await settings.getTrading()).sell.paused).toBe(false);
    expect((await settings.getTreasury())?.readings[1]).toMatchObject({ account: "mtn", low: false, error: "[mtn] HTTP 503" });

    // Paused for low MTN float, then MTN goes dark: stay paused until a real reading says it's fine.
    momoUgx.mtn = 100;
    await treasury.check();
    momoUgx.mtn = new Error("[mtn] HTTP 503");
    await treasury.check();
    expect((await settings.getTrading()).sell.paused).toBe(true);
    expect(alerts.alerts.filter((a) => a.level === "warning")).toHaveLength(2);
  });

  it("skips a sandbox account: it is not read, and a pause it caused is lifted once the real floats are fine", async () => {
    momoUgx.mtn = -25; // what the MTN sandbox reports
    await treasury.check();
    expect((await settings.getTrading()).sell).toMatchObject({ paused: true, by: TREASURY_ACTOR });

    sandbox = ["mtn"];
    await treasury.check();
    expect((await settings.getTreasury())?.readings.map((r) => r.account)).toEqual(["lightning", "airtel"]);
    expect((await settings.getTrading()).sell.paused).toBe(false);
  });
});
