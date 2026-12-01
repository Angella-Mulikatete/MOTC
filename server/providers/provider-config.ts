import { z } from "zod";

/** BOLT11 bech32 prefix per Bitcoin network. */
export const NETWORK_PREFIX = { mainnet: "bc", testnet: "tb", signet: "tbs", regtest: "bcrt" } as const;
export type BitcoinNetwork = keyof typeof NETWORK_PREFIX;

const flag = z.enum(["true", "false"]).default("false").transform((v) => v === "true");
const int = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const schema = z
  .object({
    LIGHTNING_PROVIDER: z.enum(["mock", "blink", "lnd"]).default("mock"),
    LIGHTNING_NETWORK: z.enum(["mainnet", "testnet", "signet", "regtest"]).default("mainnet"),
    /** Must be "true" before any provider may touch mainnet funds. */
    LIGHTNING_LIVE: flag,
    MAX_PAYOUT_SATS: int(100_000),
    LIGHTNING_FEE_CAP_BPS: int(50),
    LIGHTNING_MIN_FEE_CAP_SATS: int(10),
    /** Treasury: below these floats the matching side pauses (buy ← Lightning, sell ← MoMo). */
    TREASURY_MIN_LIGHTNING_SATS: int(200_000),
    TREASURY_MIN_MOMO_UGX: int(1_000_000),
    /** Reconciliation circuit breaker: this many open findings on a side pause it. */
    RECONCILE_PAUSE_AFTER: int(3),
    /** Failure circuit breaker: this many payouts sent to review within the window pause the side. */
    BREAKER_PAYOUT_FAILURES: int(3),
    BREAKER_WINDOW_MINUTES: int(30),
    /** Per-IP requests per minute (token bucket; bursts up to the same number). */
    RATE_LIMIT_QUOTES_PER_MIN: int(30),
    RATE_LIMIT_ORDERS_PER_MIN: int(10),
    /** Let the Lightning address resolver call http://localhost servers (regtest testing only). */
    LNURL_ALLOW_HTTP: flag,
    /** BTC/UGX source: "coingecko" (CoinGecko BTC/USD × open.er-api USD/UGX) or "mock" (fixed rate). */
    RATE_PROVIDER: z.enum(["coingecko", "mock"]).default("coingecko"),

    BLINK_API_URL: z.url().default("https://api.staging.blink.sv/graphql"),
    BLINK_API_KEY: z.string().optional(),
    BLINK_WALLET_ID: z.string().optional(),

    LND_REST_URL: z.url().optional(),
    LND_MACAROON_HEX: z.string().regex(/^[0-9a-f]+$/i).optional(),
    LND_TLS_CERT_PATH: z.string().optional(),

    MOMO_PROVIDER: z.enum(["mock", "live"]).default("mock"),
    /** Per-network overrides; each falls back to MOMO_PROVIDER. */
    MTN_PROVIDER: z.enum(["mock", "live"]).optional(),
    AIRTEL_PROVIDER: z.enum(["mock", "live"]).optional(),
    MTN_BASE_URL: z.url().default("https://sandbox.momodeveloper.mtn.com"),
    MTN_TARGET_ENVIRONMENT: z.string().default("sandbox"),
    MTN_CURRENCY: z.string().default("EUR"),
    MTN_CALLBACK_URL: z.url().optional(),
    MTN_COLLECTION_SUBSCRIPTION_KEY: z.string().optional(),
    MTN_COLLECTION_API_USER: z.string().optional(),
    MTN_COLLECTION_API_KEY: z.string().optional(),
    MTN_DISBURSEMENT_SUBSCRIPTION_KEY: z.string().optional(),
    MTN_DISBURSEMENT_API_USER: z.string().optional(),
    MTN_DISBURSEMENT_API_KEY: z.string().optional(),
    AIRTEL_BASE_URL: z.url().default("https://openapiuat.airtel.africa"),
    AIRTEL_CLIENT_ID: z.string().optional(),
    AIRTEL_CLIENT_SECRET: z.string().optional(),
    AIRTEL_ENCRYPTED_PIN: z.string().optional(),

    /** Secret token appended to the registered callback URLs (?token=…). */
    MTN_CALLBACK_TOKEN: z.string().min(24).optional(),
    AIRTEL_CALLBACK_TOKEN: z.string().min(24).optional(),
    /** Blink webhook signing secret from the dashboard (whsec_…). Without it Blink callbacks are rejected. */
    BLINK_WEBHOOK_SECRET: z.string().startsWith("whsec_").optional(),
  })
  .transform((env) => ({
    ...env,
    MTN_PROVIDER: env.MTN_PROVIDER ?? env.MOMO_PROVIDER,
    AIRTEL_PROVIDER: env.AIRTEL_PROVIDER ?? env.MOMO_PROVIDER,
  }))
  .superRefine((env, ctx) => {
    const need = (keys: (keyof typeof env)[]) =>
      keys
        .filter((k) => !env[k])
        .forEach((k) => ctx.addIssue({ code: "custom", path: [k], message: `${String(k)} is required for the selected provider` }));

    if (env.LIGHTNING_PROVIDER === "blink") need(["BLINK_API_KEY", "BLINK_WALLET_ID"]);
    if (env.LIGHTNING_PROVIDER === "lnd") need(["LND_REST_URL", "LND_MACAROON_HEX", "LND_TLS_CERT_PATH"]);
    if (env.MTN_PROVIDER === "live") {
      need([
        "MTN_COLLECTION_SUBSCRIPTION_KEY", "MTN_COLLECTION_API_USER", "MTN_COLLECTION_API_KEY",
        "MTN_DISBURSEMENT_SUBSCRIPTION_KEY", "MTN_DISBURSEMENT_API_USER", "MTN_DISBURSEMENT_API_KEY",
      ]);
    }
    if (env.AIRTEL_PROVIDER === "live") need(["AIRTEL_CLIENT_ID", "AIRTEL_CLIENT_SECRET", "AIRTEL_ENCRYPTED_PIN"]);

    // Guarded live mode: real bitcoin only with an explicit opt-in.
    const mainnetBlink = env.LIGHTNING_PROVIDER === "blink" && new URL(env.BLINK_API_URL).hostname === "api.blink.sv";
    const touchesMainnet = env.LIGHTNING_PROVIDER !== "mock" && (env.LIGHTNING_NETWORK === "mainnet" || mainnetBlink);
    if (touchesMainnet && !env.LIGHTNING_LIVE) {
      ctx.addIssue({ code: "custom", path: ["LIGHTNING_LIVE"], message: "Refusing to use mainnet Lightning without LIGHTNING_LIVE=true" });
    }
    if (env.LNURL_ALLOW_HTTP && env.LIGHTNING_NETWORK === "mainnet") {
      ctx.addIssue({ code: "custom", path: ["LNURL_ALLOW_HTTP"], message: "LNURL_ALLOW_HTTP is for regtest/testing only, never mainnet" });
    }
    if (mainnetBlink && env.LIGHTNING_NETWORK !== "mainnet") {
      ctx.addIssue({ code: "custom", path: ["LIGHTNING_NETWORK"], message: "api.blink.sv is mainnet; set LIGHTNING_NETWORK=mainnet" });
    }
  });

export type ProviderConfig = z.infer<typeof schema>;

/** Parses provider settings; throws a readable error listing every problem. */
export function parseProviderConfig(source: Record<string, string | undefined>): ProviderConfig {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid payment provider configuration:\n${result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  return result.data;
}
