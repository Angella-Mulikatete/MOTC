import { FEE_BPS } from "@/core/trade/constants";
import type { RatesResponse } from "@/features/rates/rates.schema";
import { MockRateProvider } from "./mock-rate-provider";
import type { RateProvider } from "./rate-provider";

// Swap the implementation here when a real feed exists; callers only see the interface.
export const rateProvider: RateProvider = new MockRateProvider();

export async function getRates(): Promise<RatesResponse> {
  return {
    ugxPerBtc: await rateProvider.getUgxPerBtc(),
    feeBps: FEE_BPS,
    fetchedAt: new Date().toISOString(),
  };
}
