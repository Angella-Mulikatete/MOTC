import { FEE_BPS } from "../constants";
import { feeFor, ugxToSats } from "./math";
import type { PricingStrategy } from "./quote";

/** Sell: user sends sats, receives UGX value minus fee (floored). */
export const sellPricing: PricingStrategy = {
  side: "sell",
  feeBps: FEE_BPS.sell,
  price({ valueUgx, rateUgxPerBtc }) {
    const feeUgx = feeFor(valueUgx, this.feeBps);
    const sats = ugxToSats(valueUgx, rateUgxPerBtc);
    return {
      side: this.side,
      rateUgxPerBtc,
      feeBps: this.feeBps,
      valueUgx,
      feeUgx,
      sats,
      youPay: { currency: "SATS", value: sats },
      youReceive: { currency: "UGX", value: Math.max(0, valueUgx - feeUgx) },
    };
  },
};
