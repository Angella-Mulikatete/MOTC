export const SIDES = ["buy", "sell"] as const;
export type Side = (typeof SIDES)[number];

export const AMOUNT_UNITS = ["ugx", "sats"] as const;
export type AmountUnit = (typeof AMOUNT_UNITS)[number];

export const NETWORKS = ["mtn", "airtel"] as const;
export type Network = (typeof NETWORKS)[number];

export type Currency = "UGX" | "SATS";

export interface Money {
  currency: Currency;
  value: number;
}
