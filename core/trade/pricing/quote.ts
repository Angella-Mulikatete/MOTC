import type { Money, Side } from "../types";

/** Everything a user sees before confirming an order. All amounts are whole units. */
export interface QuotePreview {
  side: Side;
  rateUgxPerBtc: number;
  feeBps: number;
  /** Bitcoin value of the order in UGX, before fees. */
  valueUgx: number;
  feeUgx: number;
  sats: number;
  youPay: Money;
  youReceive: Money;
}

export interface PricingInput {
  valueUgx: number;
  rateUgxPerBtc: number;
}

/** Strategy: each order side prices a trade its own way. */
export interface PricingStrategy {
  readonly side: Side;
  readonly feeBps: number;
  price(input: PricingInput): QuotePreview;
}
