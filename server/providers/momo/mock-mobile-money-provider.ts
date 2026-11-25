import type { Network } from "@/core/trade/types";
import type { MobileMoneyProvider } from "./mobile-money-provider";

/** Accepts every request; the dev simulator drives the outcome. */
export class MockMobileMoneyProvider implements MobileMoneyProvider {
  constructor(readonly network: Network) {}

  async requestToPay() {
    return { providerRef: crypto.randomUUID() };
  }

  async transfer() {
    return { providerRef: crypto.randomUUID() };
  }
}
