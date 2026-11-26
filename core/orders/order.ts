import type { QuotePreview } from "../trade/pricing";
import type { Network, Side } from "../trade/types";
import type { OrderStatus } from "./status";

export interface Quote extends QuotePreview {
  id: string;
  createdAt: string;
  expiresAt: string;
}

export interface LightningInvoice {
  bolt11: string;
  paymentHash: string;
  expiresAt: string;
}

export interface StatusChange {
  from: OrderStatus;
  to: OrderStatus;
  at: string;
  reason?: string;
  /** Who made the change: "system" (default) or "admin:<email>". */
  actor?: string;
}

export interface Order {
  ref: string;
  side: Side;
  status: OrderStatus;
  quote: Quote;
  network: Network;
  msisdn: string;
  /** Buy only: where the sats are paid. */
  lightningAddress?: string;
  /** Sell only: the invoice the user pays. */
  invoice?: LightningInvoice;
  /** Buy only: proof the Lightning payout reached the user. */
  preimage?: string;
  createdAt: string;
  updatedAt: string;
  history: StatusChange[];
  /** Optimistic-locking version; persistence rejects updates based on a stale one. */
  version: number;
}
