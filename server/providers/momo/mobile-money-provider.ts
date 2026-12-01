import type { Network } from "@/core/trade/types";

export type MomoStatus = "PENDING" | "SUCCESSFUL" | "FAILED";

export interface MomoStatusResult {
  status: MomoStatus;
  /** The network's own transaction id, for reconciliation. */
  providerTxId?: string;
  reason?: string;
}

export interface MomoRequest {
  /** International format, e.g. 256772123456. Adapters convert to what their API wants. */
  msisdn: string;
  amountUgx: number;
  /** Our reference (order ref + leg). Deterministic, so retries reuse the same provider request. */
  reference: string;
}

/** Adapter boundary for MTN MoMo / Airtel Money. Callbacks are hints; status queries are the truth. */
export interface MobileMoneyProvider {
  readonly network: Network;
  /** A sandbox account has no real float: the treasury check and the payout float check skip it. Never true in production. */
  readonly sandbox?: boolean;
  /** Sends the USSD/push prompt asking the user to approve a payment to the desk. */
  requestToPay(input: MomoRequest): Promise<{ providerRef: string }>;
  getCollectionStatus(providerRef: string): Promise<MomoStatusResult>;
  /** Pays UGX from the desk's disbursement account to the user. */
  transfer(input: MomoRequest): Promise<{ providerRef: string }>;
  getTransferStatus(providerRef: string): Promise<MomoStatusResult>;
  /** Spendable balance of the desk's disbursement (payout) account, in the account currency. */
  getPayoutBalanceUgx(): Promise<number>;
}
