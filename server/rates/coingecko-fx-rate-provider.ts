import { z } from "zod";
import { providerFetch } from "@/server/providers/provider-error";
import { RatesUnavailableError, type RateProvider } from "./rate-provider";

const BTC_USD_URL = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd";
const USD_FX_URL = "https://open.er-api.com/v6/latest/USD";

const btcUsdResponse = z.object({ bitcoin: z.object({ usd: z.number().positive() }) });
const fxResponse = z.object({ result: z.literal("success"), rates: z.object({ UGX: z.number().positive() }) });

interface Feed {
  /** Refetch once a value is older than this. */
  ttlMs: number;
  /** Never price on a value older than this; fail closed instead. */
  maxAgeMs: number;
  fetch: () => Promise<number>;
}

export interface CoinGeckoFxOptions {
  now?: () => number;
  btcTtlMs?: number;
  btcMaxAgeMs?: number;
  fxTtlMs?: number;
  fxMaxAgeMs?: number;
}

/**
 * BTC/UGX = BTC/USD (CoinGecko) × USD/UGX (open.er-api.com, updated daily). Few venues quote
 * UGX directly, so the rate is crossed through USD. Each leg is cached; when a refresh fails
 * the last value is used until it is too old, then quoting stops with RatesUnavailableError.
 */
export class CoinGeckoFxRateProvider implements RateProvider {
  private readonly now: () => number;
  private readonly feeds: Record<"btcUsd" | "usdUgx", Feed>;
  private readonly cache = new Map<string, { value: number; at: number }>();
  private readonly inFlight = new Map<string, Promise<number>>();

  constructor(options: CoinGeckoFxOptions = {}) {
    this.now = options.now ?? Date.now;
    this.feeds = {
      btcUsd: {
        ttlMs: options.btcTtlMs ?? 30_000,
        maxAgeMs: options.btcMaxAgeMs ?? 5 * 60_000,
        fetch: async () => btcUsdResponse.parse(await (await providerFetch("coingecko", BTC_USD_URL, { headers: { Accept: "application/json" } })).json()).bitcoin.usd,
      },
      usdUgx: {
        ttlMs: options.fxTtlMs ?? 60 * 60_000,
        maxAgeMs: options.fxMaxAgeMs ?? 48 * 60 * 60_000,
        fetch: async () => fxResponse.parse(await (await providerFetch("fx", USD_FX_URL, { headers: { Accept: "application/json" } })).json()).rates.UGX,
      },
    };
  }

  async getUgxPerBtc() {
    const [btcUsd, usdUgx] = await Promise.all([this.read("btcUsd"), this.read("usdUgx")]);
    return Math.round(btcUsd * usdUgx);
  }

  private async read(name: keyof CoinGeckoFxRateProvider["feeds"]): Promise<number> {
    const feed = this.feeds[name];
    const cached = this.cache.get(name);
    if (cached && this.now() - cached.at < feed.ttlMs) return cached.value;

    try {
      return await this.refresh(name, feed);
    } catch (error) {
      if (cached && this.now() - cached.at < feed.maxAgeMs) {
        console.warn(`[rates] ${name} refresh failed, using value from ${new Date(cached.at).toISOString()}: ${(error as Error).message}`);
        return cached.value;
      }
      throw new RatesUnavailableError(`${name}: ${(error as Error).message}`);
    }
  }

  /** One request per feed at a time, however many callers are waiting. */
  private refresh(name: string, feed: Feed): Promise<number> {
    let pending = this.inFlight.get(name);
    if (!pending) {
      pending = feed
        .fetch()
        .then((value) => {
          this.cache.set(name, { value, at: this.now() });
          return value;
        })
        .finally(() => this.inFlight.delete(name));
      this.inFlight.set(name, pending);
    }
    return pending;
  }
}
