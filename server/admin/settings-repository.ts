import type { Side } from "@/core/trade/types";

/** Circuit breaker: when a side is paused, no new quotes are issued for it. */
export type TradingStatus = Record<Side, { paused: boolean; reason?: string; by?: string; at?: string }>;

export const TRADING_OPEN: TradingStatus = { buy: { paused: false }, sell: { paused: false } };

/** Runtime switches ops can change without a deploy (doc: freeze trading). */
export interface SettingsRepository {
  getTrading(): Promise<TradingStatus>;
  setTrading(status: TradingStatus, by: string): Promise<void>;
}

export class InMemorySettingsRepository implements SettingsRepository {
  private trading: TradingStatus = TRADING_OPEN;

  async getTrading() {
    return this.trading;
  }

  async setTrading(status: TradingStatus) {
    this.trading = status;
  }
}
