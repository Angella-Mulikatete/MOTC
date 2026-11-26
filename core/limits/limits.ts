import type { Side } from "@/core/trade/types";

/** What one phone number may trade on one side, in UGX of trade value. */
export interface TradeLimits {
  minUgx: number;
  maxUgx: number;
  dailyMaxUgx: number;
  /** Rolling 30 days. */
  monthlyMaxUgx: number;
}

/** Global settings for one side: the per-number defaults plus the desk-wide payout cap. */
export interface SideLimits extends TradeLimits {
  hourlyPayoutMaxUgx: number;
}

/** A per-number override: any field left out inherits the global value. */
export type LimitOverride = Partial<TradeLimits>;

export const TRADE_LIMIT_FIELDS = ["minUgx", "maxUgx", "dailyMaxUgx", "monthlyMaxUgx"] as const satisfies readonly (keyof TradeLimits)[];

/** Starting values until ops edit them in the console. */
export const DEFAULT_LIMITS: Record<Side, SideLimits> = {
  buy: { minUgx: 5_000, maxUgx: 2_000_000, dailyMaxUgx: 5_000_000, monthlyMaxUgx: 20_000_000, hourlyPayoutMaxUgx: 10_000_000 },
  sell: { minUgx: 5_000, maxUgx: 2_000_000, dailyMaxUgx: 5_000_000, monthlyMaxUgx: 20_000_000, hourlyPayoutMaxUgx: 10_000_000 },
};

export const DAY_MS = 24 * 3_600_000;
export const MONTH_MS = 30 * DAY_MS;
export const HOUR_MS = 3_600_000;

const ugx = (n: number) => `${new Intl.NumberFormat("en-US").format(n)} UGX`;

export function effectiveLimits(global: TradeLimits, override?: LimitOverride): TradeLimits {
  return { ...global, ...Object.fromEntries(Object.entries(override ?? {}).filter(([, v]) => v !== undefined)) };
}

/** Per-trade size. Returns the message to show, or undefined when allowed. */
export function tradeSizeProblem(limits: TradeLimits, valueUgx: number): string | undefined {
  if (limits.maxUgx === 0) return "This number can't trade right now. Please contact support.";
  if (valueUgx < limits.minUgx) return `The minimum trade is ${ugx(limits.minUgx)}.`;
  if (valueUgx > limits.maxUgx) return `The maximum per trade is ${ugx(limits.maxUgx)}.`;
  return undefined;
}

/** Totals already used by this number on this side (orders that haven't expired, failed or been refunded). */
export interface Usage {
  dayUgx: number;
  monthUgx: number;
}

/** Size plus the number's daily and 30-day totals including this trade. */
export function orderProblem(limits: TradeLimits, valueUgx: number, used: Usage): string | undefined {
  const size = tradeSizeProblem(limits, valueUgx);
  if (size) return size;
  if (used.dayUgx + valueUgx > limits.dailyMaxUgx) {
    return `This trade would pass your daily limit of ${ugx(limits.dailyMaxUgx)} (${ugx(Math.max(0, limits.dailyMaxUgx - used.dayUgx))} left today).`;
  }
  if (used.monthUgx + valueUgx > limits.monthlyMaxUgx) {
    return `This trade would pass your 30-day limit of ${ugx(limits.monthlyMaxUgx)} (${ugx(Math.max(0, limits.monthlyMaxUgx - used.monthUgx))} left).`;
  }
  return undefined;
}

/** Ops-side sanity: min ≤ max ≤ daily ≤ monthly, all whole and non-negative. */
export function invalidLimits(l: SideLimits | TradeLimits): string | undefined {
  const values = Object.values(l);
  if (!values.every((v) => Number.isSafeInteger(v) && v >= 0)) return "Limits must be whole UGX amounts, 0 or more";
  if (l.minUgx > l.maxUgx) return "Minimum can't be above the per-trade maximum";
  if (l.maxUgx > l.dailyMaxUgx) return "Per-trade maximum can't be above the daily maximum";
  if (l.dailyMaxUgx > l.monthlyMaxUgx) return "Daily maximum can't be above the 30-day maximum";
  return undefined;
}
