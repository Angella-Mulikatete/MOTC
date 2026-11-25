import type { LightningInvoice } from "@/core/orders";

export type InvoiceStatus = "PENDING" | "PAID" | "EXPIRED";

export type PaymentResult =
  | { status: "SUCCEEDED"; preimage?: string; feeSats: number }
  /** In flight; check again later. Never pay the same invoice twice meanwhile. */
  | { status: "PENDING" }
  /** This invoice was already paid (e.g. a retried job). */
  | { status: "ALREADY_PAID" }
  | { status: "FAILED"; reason: string };

/** Adapter boundary for any Lightning backend (Blink, LND, mock). No business rules here. */
export interface LightningProvider {
  readonly name: string;
  /** `externalId` ties the invoice to our order in the provider's records. */
  createInvoice(input: { sats: number; memo: string; expiresAt: Date; externalId: string }): Promise<LightningInvoice>;
  getInvoiceStatus(paymentHash: string): Promise<{ status: InvoiceStatus; preimage?: string }>;
  /** Pays a BOLT11 invoice, refusing if the routing fee would exceed `maxFeeSats`. */
  payInvoice(input: { bolt11: string; maxFeeSats: number }): Promise<PaymentResult>;
  getBalanceSats(): Promise<number>;
}
