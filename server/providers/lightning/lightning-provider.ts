import type { LightningInvoice } from "@/core/orders";

/** Adapter boundary for any Lightning backend (hosted wallet API, LND, mock). */
export interface LightningProvider {
  createInvoice(input: { sats: number; memo: string; expiresAt: Date }): Promise<LightningInvoice>;
  payLightningAddress(input: { address: string; sats: number }): Promise<{ preimage: string }>;
}
