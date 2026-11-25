import type { Network } from "@/core/trade/types";
import { singleton } from "@/server/lib/singleton";
import type { LightningProvider } from "./lightning/lightning-provider";
import { MockLightningProvider } from "./lightning/mock-lightning-provider";
import type { MobileMoneyProvider } from "./momo/mobile-money-provider";
import { MockMobileMoneyProvider } from "./momo/mock-mobile-money-provider";

// Factory: the one place that decides which concrete provider each port gets.
// Swap mocks for Blink / MTN / Airtel adapters here when credentials exist.

export const getLightningProvider = (): LightningProvider =>
  singleton("lightning", () => new MockLightningProvider());

export const getMobileMoneyProvider = (network: Network): MobileMoneyProvider =>
  singleton(`momo:${network}`, () => new MockMobileMoneyProvider(network));
