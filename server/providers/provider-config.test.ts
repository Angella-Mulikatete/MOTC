import { describe, expect, it } from "vitest";
import { parseProviderConfig } from "./provider-config";

const blink = { LIGHTNING_PROVIDER: "blink", BLINK_API_KEY: "k", BLINK_WALLET_ID: "w" };

describe("parseProviderConfig", () => {
  it("defaults to mocks, so dev and tests never touch real money", () => {
    expect(parseProviderConfig({})).toMatchObject({ LIGHTNING_PROVIDER: "mock", MOMO_PROVIDER: "mock", MAX_PAYOUT_SATS: 100_000 });
  });

  it("accepts Blink staging on signet", () => {
    expect(parseProviderConfig({ ...blink, LIGHTNING_NETWORK: "signet" })).toMatchObject({ BLINK_API_URL: "https://api.staging.blink.sv/graphql" });
  });

  it("refuses mainnet Blink without LIGHTNING_LIVE=true", () => {
    const mainnet = { ...blink, BLINK_API_URL: "https://api.blink.sv/graphql", LIGHTNING_NETWORK: "mainnet" };
    expect(() => parseProviderConfig(mainnet)).toThrow(/LIGHTNING_LIVE/);
    expect(parseProviderConfig({ ...mainnet, LIGHTNING_LIVE: "true" }).LIGHTNING_LIVE).toBe(true);
  });

  it("refuses the mainnet Blink URL with a non-mainnet network label", () => {
    expect(() => parseProviderConfig({ ...blink, BLINK_API_URL: "https://api.blink.sv/graphql", LIGHTNING_NETWORK: "signet", LIGHTNING_LIVE: "true" })).toThrow(
      /set LIGHTNING_NETWORK=mainnet/,
    );
  });

  it("never allows plain-http Lightning address servers on mainnet", () => {
    expect(() => parseProviderConfig({ LNURL_ALLOW_HTTP: "true", LIGHTNING_NETWORK: "mainnet" })).toThrow(/regtest\/testing only/);
    expect(parseProviderConfig({ LNURL_ALLOW_HTTP: "true", LIGHTNING_NETWORK: "regtest" }).LNURL_ALLOW_HTTP).toBe(true);
  });

  it("lists every missing credential for the selected provider", () => {
    expect(() => parseProviderConfig({ LIGHTNING_PROVIDER: "lnd", LIGHTNING_NETWORK: "regtest" })).toThrow(/LND_REST_URL[\s\S]*LND_MACAROON_HEX[\s\S]*LND_TLS_CERT_PATH/);
    expect(() => parseProviderConfig({ MOMO_PROVIDER: "live" })).toThrow(/MTN_COLLECTION_SUBSCRIPTION_KEY[\s\S]*AIRTEL_ENCRYPTED_PIN/);
  });

  it("lets each MoMo network override MOMO_PROVIDER and only requires that network's credentials", () => {
    const mtn = {
      MTN_COLLECTION_SUBSCRIPTION_KEY: "s", MTN_COLLECTION_API_USER: "u", MTN_COLLECTION_API_KEY: "k",
      MTN_DISBURSEMENT_SUBSCRIPTION_KEY: "s", MTN_DISBURSEMENT_API_USER: "u", MTN_DISBURSEMENT_API_KEY: "k",
    };
    expect(parseProviderConfig({ MTN_PROVIDER: "live", ...mtn })).toMatchObject({ MTN_PROVIDER: "live", AIRTEL_PROVIDER: "mock" });
    expect(() => parseProviderConfig({ MTN_PROVIDER: "live" })).toThrow(/MTN_COLLECTION_API_KEY/);
    expect(() => parseProviderConfig({ MOMO_PROVIDER: "live", AIRTEL_PROVIDER: "mock", ...mtn })).not.toThrow();
  });
});
