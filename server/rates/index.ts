import { FEE_BPS } from "@/core/trade/constants";
import type { RatesResponse } from "@/features/rates/rates.schema";
import { singleton } from "@/server/lib/singleton";
import { providerConfig } from "@/server/providers";
import { CoinGeckoFxRateProvider } from "./coingecko-fx-rate-provider";
import { MockRateProvider } from "./mock-rate-provider";
import type { RateProvider } from "./rate-provider";

/** RATE_PROVIDER: "coingecko" (live market, default) or "mock" (fixed 330,000,000 UGX/BTC). One per process so the cache is shared. */
const getRateProvider = () =>
  singleton<RateProvider>("rate-provider", () =>
    providerConfig().RATE_PROVIDER === "mock" ? new MockRateProvider() : new CoinGeckoFxRateProvider(),
  );

export const rateProvider: RateProvider = { getUgxPerBtc: () => getRateProvider().getUgxPerBtc() };

export async function getRates(): Promise<RatesResponse> {
  return {
    ugxPerBtc: await rateProvider.getUgxPerBtc(),
    feeBps: FEE_BPS,
    fetchedAt: new Date().toISOString(),
  };
}
