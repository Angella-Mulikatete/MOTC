import { BPS_DENOMINATOR, SATS_PER_BTC } from "../constants";

// Integer (bigint) math so large UGX amounts never lose precision. Results floor.

export function feeFor(valueUgx: number, feeBps: number): number {
  return Number((BigInt(valueUgx) * BigInt(feeBps)) / BPS_DENOMINATOR);
}

export function ugxToSats(valueUgx: number, rateUgxPerBtc: number): number {
  if (rateUgxPerBtc <= 0) return 0;
  return Number((BigInt(valueUgx) * SATS_PER_BTC) / BigInt(rateUgxPerBtc));
}

export function satsToUgx(sats: number, rateUgxPerBtc: number): number {
  return Number((BigInt(sats) * BigInt(rateUgxPerBtc)) / SATS_PER_BTC);
}
