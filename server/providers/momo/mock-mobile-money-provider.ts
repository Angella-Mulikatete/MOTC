import type { Network } from "@/core/trade/types";
import type { MobileMoneyProvider, MomoRequest } from "./mobile-money-provider";

/** Accepts every request and reports success; the dev payment simulator drives order outcomes. */
export class MockMobileMoneyProvider implements MobileMoneyProvider {
  constructor(
    readonly network: Network,
    private readonly balanceUgx = 50_000_000,
  ) {}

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

  async getPayoutBalanceUgx() {
    return this.balanceUgx;
  }
}
