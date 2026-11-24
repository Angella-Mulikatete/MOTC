import type { Side } from "./types";

// BigInt() instead of `n` literals: tsconfig targets ES2017.
export const SATS_PER_BTC = BigInt(100_000_000);
export const BPS_DENOMINATOR = BigInt(10_000);

/** Fees in basis points (1 bps = 0.01%). Kept as config so they can change without code edits. */
export const FEE_BPS: Record<Side, number> = {
  buy: 350,
  sell: 450,
};
