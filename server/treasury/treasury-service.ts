import type { Network, Side } from "@/core/trade/types";
import { formatNumber } from "@/lib/format";
import type { FloatAccount, FloatReading, SettingsRepository, TreasurySnapshot } from "@/server/admin/settings-repository";
import type { OpsAlerts } from "@/server/ops/ops-alerts";
import type { LightningProvider } from "@/server/providers/lightning/lightning-provider";
import type { MobileMoneyProvider } from "@/server/providers/momo/mobile-money-provider";

/** Actor recorded on pauses this job makes; only these are lifted automatically. */
export const TREASURY_ACTOR = "system:treasury";

export interface TreasuryThresholds {
  minLightningSats: number;
  minMomoUgx: number;
}

interface Deps {
  lightning: Pick<LightningProvider, "getBalanceSats">;
  momo: (network: Network) => Pick<MobileMoneyProvider, "getPayoutBalanceUgx" | "sandbox">;
  networks: readonly Network[];
  settings: SettingsRepository;
  alerts: OpsAlerts;
  thresholds: TreasuryThresholds;
  now?: () => number;
}

/** Which float each side pays out from: buys send sats, sells send mobile money. */
const SIDE_ACCOUNTS: Record<Side, (a: FloatAccount) => boolean> = {
  buy: (a) => a === "lightning",
  sell: (a) => a !== "lightning",
};

const lowReason = (r: FloatReading) => {
  const unit = r.unit === "sats" ? "sats" : "UGX";
  return `${r.account === "lightning" ? "Lightning" : r.account.toUpperCase()} float low: ${formatNumber(r.balance!)} ${unit} (minimum ${formatNumber(r.min)} ${unit})`;
};

/**
 * treasury-check job: reads every float, stores the snapshot for the console, and pauses
 * a side whose float is below its threshold. It lifts only pauses it made itself, once the
 * float recovers; a pause by an operator stays until an operator lifts it. A balance that
 * can't be read changes nothing (a provider outage is not a low float). Sandbox mobile money
 * accounts are skipped: their balance is meaningless, so they neither pause nor hold a pause.
 */
export class TreasuryService {
  private readonly now: () => number;

  constructor(private readonly deps: Deps) {
    this.now = deps.now ?? Date.now;
  }

  async check(): Promise<TreasurySnapshot> {
    const { thresholds, networks } = this.deps;
    const readings = await Promise.all([
      this.read("lightning", "sats", thresholds.minLightningSats, () => this.deps.lightning.getBalanceSats()),
      ...networks
        .filter((n) => !this.deps.momo(n).sandbox)
        .map((n) => this.read(n, "ugx", thresholds.minMomoUgx, () => this.deps.momo(n).getPayoutBalanceUgx())),
    ]);
    const snapshot = { at: new Date(this.now()).toISOString(), readings };
    await this.deps.settings.setTreasury(snapshot);

    for (const r of readings.filter((r) => r.error)) {
      await this.deps.alerts.notify({ level: "warning", source: "treasury", message: `${r.account} balance unavailable: ${r.error}` });
    }
    const trading = await this.deps.settings.getTrading();
    for (const side of ["buy", "sell"] as const) {
      const own = readings.filter((r) => SIDE_ACCOUNTS[side](r.account));
      const low = own.filter((r) => r.low);
      const current = trading[side];

      if (low.length > 0 && !current.paused) {
        const reason = low.map(lowReason).join("; ");
        await this.deps.settings.setSide(side, { paused: true, reason, by: TREASURY_ACTOR, at: snapshot.at }, TREASURY_ACTOR);
        await this.deps.alerts.notify({ level: "critical", source: "treasury", message: `${side} paused: ${reason}` });
      } else if (low.length === 0 && current.paused && current.by === TREASURY_ACTOR && own.every((r) => !r.error)) {
        await this.deps.settings.setSide(side, { paused: false, by: TREASURY_ACTOR, at: snapshot.at }, TREASURY_ACTOR);
        await this.deps.alerts.notify({ level: "info", source: "treasury", message: `${side} resumed: float back above minimum` });
      }
    }
    return snapshot;
  }

  private async read(account: FloatAccount, unit: FloatReading["unit"], min: number, balance: () => Promise<number>): Promise<FloatReading> {
    try {
      const value = await balance();
      return { account, unit, balance: value, min, low: value < min };
    } catch (error) {
      return { account, unit, min, low: false, error: (error as Error).message };
    }
  }
}
