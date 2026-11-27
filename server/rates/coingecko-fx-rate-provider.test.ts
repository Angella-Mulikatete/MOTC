import { afterEach, describe, expect, it, vi } from "vitest";
import { CoinGeckoFxRateProvider } from "./coingecko-fx-rate-provider";
import { RatesUnavailableError } from "./rate-provider";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Stubs fetch: BTC/USD and USD/UGX answers, each either a number or an HTTP status to fail with. */
function stubFeeds(feeds: { btcUsd: number | { status: number }; usdUgx: number | { status: number } }) {
  const fetch = vi.fn(async (url: string) => {
    const leg = url.includes("coingecko") ? feeds.btcUsd : feeds.usdUgx;
    if (typeof leg !== "number") return json({ error: "down" }, leg.status);
    return url.includes("coingecko") ? json({ bitcoin: { usd: leg } }) : json({ result: "success", rates: { UGX: leg } });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("CoinGeckoFxRateProvider", () => {
  it("crosses BTC/USD with USD/UGX and rounds to whole shillings", async () => {
    stubFeeds({ btcUsd: 95_000.5, usdUgx: 3_650.25 });
    expect(await new CoinGeckoFxRateProvider().getUgxPerBtc()).toBe(Math.round(95_000.5 * 3_650.25));
  });

  it("serves from cache within the TTL and makes one request per feed for concurrent callers", async () => {
    const fetch = stubFeeds({ btcUsd: 90_000, usdUgx: 3_700 });
    const rates = new CoinGeckoFxRateProvider();
    await Promise.all([rates.getUgxPerBtc(), rates.getUgxPerBtc(), rates.getUgxPerBtc()]);
    await rates.getUgxPerBtc();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("refetches BTC/USD after its TTL", async () => {
    let now = 0;
    stubFeeds({ btcUsd: 90_000, usdUgx: 3_700 });
    const rates = new CoinGeckoFxRateProvider({ now: () => now, btcTtlMs: 30_000 });
    await rates.getUgxPerBtc();
    now = 31_000;
    const fetch = stubFeeds({ btcUsd: 91_000, usdUgx: 3_700 });
    expect(await rates.getUgxPerBtc()).toBe(91_000 * 3_700);
    // Only BTC/USD expired; USD/UGX (1h TTL) still comes from the cache.
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the last value when a refresh fails, while it is younger than the max age", async () => {
    let now = 0;
    stubFeeds({ btcUsd: 90_000, usdUgx: 3_700 });
    const rates = new CoinGeckoFxRateProvider({ now: () => now, btcTtlMs: 30_000, btcMaxAgeMs: 300_000 });
    await rates.getUgxPerBtc();
    now = 60_000;
    stubFeeds({ btcUsd: { status: 503 }, usdUgx: 3_700 });
    expect(await rates.getUgxPerBtc()).toBe(90_000 * 3_700);
  });

  it("fails closed once the last value is too old", async () => {
    let now = 0;
    stubFeeds({ btcUsd: 90_000, usdUgx: 3_700 });
    const rates = new CoinGeckoFxRateProvider({ now: () => now, btcTtlMs: 30_000, btcMaxAgeMs: 300_000 });
    await rates.getUgxPerBtc();
    now = 301_000;
    stubFeeds({ btcUsd: { status: 503 }, usdUgx: 3_700 });
    await expect(rates.getUgxPerBtc()).rejects.toMatchObject({ status: 503 });
  });

  it("fails closed with no data at all, and on a malformed response", async () => {
    stubFeeds({ btcUsd: { status: 429 }, usdUgx: 3_700 });
    await expect(new CoinGeckoFxRateProvider().getUgxPerBtc()).rejects.toBeInstanceOf(RatesUnavailableError);

    vi.stubGlobal("fetch", vi.fn(async () => json({ bitcoin: { usd: -1 } })));
    await expect(new CoinGeckoFxRateProvider().getUgxPerBtc()).rejects.toBeInstanceOf(RatesUnavailableError);
  });
});
