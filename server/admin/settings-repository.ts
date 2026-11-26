import type { Side } from "@/core/trade/types";

export interface SideStatus {
  paused: boolean;
  reason?: string;
  /** Who last paused or resumed it: an admin email, or a `system:` job (treasury, reconcile, breaker). */
  by?: string;
  /** When it was last paused or resumed. */
  at?: string;
}

/** Circuit breaker: when a side is paused, no new quotes are issued for it. */
export type TradingStatus = Record<Side, SideStatus>;

export const TRADING_OPEN: TradingStatus = { buy: { paused: false }, sell: { paused: false } };

export type FloatAccount = "lightning" | "mtn" | "airtel";

/** One float balance as last seen by the treasury check. */
export interface FloatReading {
  account: FloatAccount;
  unit: "sats" | "ugx";
  /** Undefined when the provider could not be reached. */
  balance?: number;
  min: number;
  low: boolean;
  error?: string;
}

export interface TreasurySnapshot {
  at: string;
  readings: FloatReading[];
}

/** Runtime switches and readings ops can see and change without a deploy. */
export interface SettingsRepository {
  getTrading(): Promise<TradingStatus>;
  /** Changes one side only, so concurrent writers to the other side can't clobber it. */
  setSide(side: Side, status: SideStatus, by: string): Promise<void>;
  getTreasury(): Promise<TreasurySnapshot | undefined>;
  setTreasury(snapshot: TreasurySnapshot): Promise<void>;
}

export class InMemorySettingsRepository implements SettingsRepository {
  private trading: TradingStatus = TRADING_OPEN;
  private treasury?: TreasurySnapshot;
  /** Who made the last trading change (mirrors app_settings.updated_by). */
  updatedBy?: string;

  async getTrading() {
    return this.trading;
  }

  async setSide(side: Side, status: SideStatus, by: string) {
    this.trading = { ...this.trading, [side]: status };
    this.updatedBy = by;
  }

  async getTreasury() {
    return this.treasury;
  }

  async setTreasury(snapshot: TreasurySnapshot) {
    this.treasury = snapshot;
  }
}
