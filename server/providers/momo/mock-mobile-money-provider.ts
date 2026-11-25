import type { Network } from "@/core/trade/types";
import type { MobileMoneyProvider, MomoRequest } from "./mobile-money-provider";

/** Accepts every request and reports success; the dev payment simulator drives order outcomes. */
export class MockMobileMoneyProvider implements MobileMoneyProvider {
  constructor(readonly network: Network) {}

  async requestToPay({ reference }: MomoRequest) {
    return { providerRef: `${reference}-C` };
  }

  async getCollectionStatus() {
    return { status: "SUCCESSFUL" as const };
  }

  async transfer({ reference }: MomoRequest) {
    return { providerRef: `${reference}-D` };
  }

  async getTransferStatus() {
    return { status: "SUCCESSFUL" as const };
  }
}
