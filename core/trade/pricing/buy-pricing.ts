import { FEE_BPS } from "../constants";
import { feeFor, ugxToSats } from "./math";
import type { PricingStrategy } from "./quote";

/** Buy: user pays UGX value + fee, receives sats (floored, never more than paid for). */
export const buyPricing: PricingStrategy = {
  side: "buy",
  feeBps: FEE_BPS.buy,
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
      youPay: { currency: "UGX", value: valueUgx + feeUgx },
      youReceive: { currency: "SATS", value: sats },
    };
  },
};
