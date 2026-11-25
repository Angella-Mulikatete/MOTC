import type { AmountUnit, Side } from "../types";
import { buyPricing } from "./buy-pricing";
import { satsToUgx } from "./math";
import type { PricingStrategy, QuotePreview } from "./quote";
import { sellPricing } from "./sell-pricing";

const strategies: Record<Side, PricingStrategy> = {
  buy: buyPricing,
  sell: sellPricing,
};

/** Factory: returns the pricing strategy for an order side. */
export function createPricing(side: Side): PricingStrategy {
  return strategies[side];
}

interface PreviewInput {
  side: Side;
  amount: number;
  unit: AmountUnit;
  rateUgxPerBtc: number;
}

/** Prices a user-entered amount in either unit. Returns null when there is nothing to price. */
export function previewQuote({ side, amount, unit, rateUgxPerBtc }: PreviewInput): QuotePreview | null {
  if (!Number.isSafeInteger(amount) || amount <= 0 || rateUgxPerBtc <= 0) return null;
  const valueUgx = unit === "ugx" ? amount : satsToUgx(amount, rateUgxPerBtc);
  return createPricing(side).price({ valueUgx, rateUgxPerBtc });
}
