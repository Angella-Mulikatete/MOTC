import type { Network } from "@/core/trade/types";

/** Adapter boundary for MTN MoMo / Airtel Money (collection + disbursement). */
export interface MobileMoneyProvider {
  readonly network: Network;
  requestToPay(input: { msisdn: string; amountUgx: number; reference: string }): Promise<{ providerRef: string }>;
  transfer(input: { msisdn: string; amountUgx: number; reference: string }): Promise<{ providerRef: string }>;
}
