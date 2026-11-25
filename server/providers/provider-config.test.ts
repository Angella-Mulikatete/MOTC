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

  it("lists every missing credential for the selected provider", () => {
    expect(() => parseProviderConfig({ LIGHTNING_PROVIDER: "lnd", LIGHTNING_NETWORK: "regtest" })).toThrow(/LND_REST_URL[\s\S]*LND_MACAROON_HEX[\s\S]*LND_TLS_CERT_PATH/);
    expect(() => parseProviderConfig({ MOMO_PROVIDER: "live" })).toThrow(/MTN_COLLECTION_SUBSCRIPTION_KEY[\s\S]*AIRTEL_ENCRYPTED_PIN/);
  });
});
