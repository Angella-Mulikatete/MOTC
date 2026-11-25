import { readFileSync } from "node:fs";
import type { Network } from "@/core/trade/types";
import { singleton } from "@/server/lib/singleton";
import { AirtelMoneyProvider } from "./momo/airtel/airtel-money-provider";
import { BlinkClient } from "./lightning/blink/blink-client";
import { BlinkLightningProvider } from "./lightning/blink/blink-lightning-provider";
import { GuardedLightningProvider, type PayoutLimits } from "./lightning/guarded-lightning-provider";
import { LightningAddressResolver } from "./lightning/lightning-address";
import type { LightningProvider } from "./lightning/lightning-provider";
import { LndClient } from "./lightning/lnd/lnd-client";
import { LndLightningProvider } from "./lightning/lnd/lnd-lightning-provider";
import { MockLightningProvider } from "./lightning/mock-lightning-provider";
import type { MobileMoneyProvider } from "./momo/mobile-money-provider";
import { MockMobileMoneyProvider } from "./momo/mock-mobile-money-provider";
import { MtnMomoProvider } from "./momo/mtn/mtn-momo-provider";
import { NETWORK_PREFIX, parseProviderConfig, type ProviderConfig } from "./provider-config";

// Factory: the one place that turns configuration into concrete providers.
// Everything else depends only on the LightningProvider / MobileMoneyProvider interfaces.

export const providerConfig = (): ProviderConfig => singleton("provider-config", () => parseProviderConfig(process.env));

export const payoutLimits = (): PayoutLimits => {
  const c = providerConfig();
  return { maxPayoutSats: c.MAX_PAYOUT_SATS, feeCapBps: c.LIGHTNING_FEE_CAP_BPS, minFeeCapSats: c.LIGHTNING_MIN_FEE_CAP_SATS };
};

function createLightning(c: ProviderConfig): LightningProvider {
  switch (c.LIGHTNING_PROVIDER) {
    case "blink":
      return new BlinkLightningProvider(new BlinkClient({ url: c.BLINK_API_URL, apiKey: c.BLINK_API_KEY!, walletId: c.BLINK_WALLET_ID! }));
    case "lnd":
      return new LndLightningProvider(
        new LndClient({ restUrl: c.LND_REST_URL!, macaroonHex: c.LND_MACAROON_HEX!, tlsCertPem: readFileSync(c.LND_TLS_CERT_PATH!, "utf8") }),
      );
    default:
      return new MockLightningProvider();
  }
}

/** Every real provider sits behind the payout guard (per-payout cap, fee cap). */
export const getLightningProvider = (): LightningProvider =>
  singleton("lightning", () => new GuardedLightningProvider(createLightning(providerConfig()), payoutLimits()));

export const getLightningAddressResolver = () =>
  singleton("lnurl", () => {
    const c = providerConfig();
    return new LightningAddressResolver(NETWORK_PREFIX[c.LIGHTNING_NETWORK], c.LNURL_ALLOW_HTTP);
  });

function createMomo(network: Network, c: ProviderConfig): MobileMoneyProvider {
  const mode = network === "mtn" ? c.MTN_PROVIDER : c.AIRTEL_PROVIDER;
  if (mode === "mock") return new MockMobileMoneyProvider(network);
  if (network === "mtn") {
    return new MtnMomoProvider({
      baseUrl: c.MTN_BASE_URL,
      targetEnvironment: c.MTN_TARGET_ENVIRONMENT,
      currency: c.MTN_CURRENCY,
      callbackUrl: c.MTN_CALLBACK_URL,
      collection: { subscriptionKey: c.MTN_COLLECTION_SUBSCRIPTION_KEY!, apiUser: c.MTN_COLLECTION_API_USER!, apiKey: c.MTN_COLLECTION_API_KEY! },
      disbursement: { subscriptionKey: c.MTN_DISBURSEMENT_SUBSCRIPTION_KEY!, apiUser: c.MTN_DISBURSEMENT_API_USER!, apiKey: c.MTN_DISBURSEMENT_API_KEY! },
    });
  }
  return new AirtelMoneyProvider({
    baseUrl: c.AIRTEL_BASE_URL,
    clientId: c.AIRTEL_CLIENT_ID!,
    clientSecret: c.AIRTEL_CLIENT_SECRET!,
    encryptedPin: c.AIRTEL_ENCRYPTED_PIN!,
  });
}

export const getMobileMoneyProvider = (network: Network): MobileMoneyProvider =>
  singleton(`momo:${network}`, () => createMomo(network, providerConfig()));
