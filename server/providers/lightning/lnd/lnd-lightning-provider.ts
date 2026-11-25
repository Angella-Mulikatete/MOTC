import type { LightningInvoice } from "@/core/orders";
import type { InvoiceStatus, LightningProvider, PaymentResult } from "../lightning-provider";
import type { LndClient } from "./lnd-client";

const b64ToHex = (b64: string) => Buffer.from(b64, "base64").toString("hex");

const invoiceState: Record<string, InvoiceStatus> = {
  OPEN: "PENDING",
  ACCEPTED: "PENDING", // hold invoice: HTLC held, not settled yet
  SETTLED: "PAID",
  CANCELED: "EXPIRED",
};

/** Own-node backend over LND REST (phase 2; also our Polar regtest test target). */
export class LndLightningProvider implements LightningProvider {
  readonly name = "lnd";

  constructor(private readonly lnd: LndClient) {}

  async createInvoice({ sats, memo, expiresAt }: { sats: number; memo: string; expiresAt: Date; externalId: string }) {
    const expiry = Math.max(60, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
    const res = await this.lnd.call<{ r_hash: string; payment_request: string }>("POST", "/v1/invoices", {
      value: String(sats),
      memo,
      expiry: String(expiry),
    });
    return {
      bolt11: res.payment_request,
      paymentHash: b64ToHex(res.r_hash),
      expiresAt: new Date(Date.now() + expiry * 1000).toISOString(),
    } satisfies LightningInvoice;
  }

  async getInvoiceStatus(paymentHash: string) {
    const res = await this.lnd.call<{ state: string; r_preimage?: string }>("GET", `/v1/invoice/${paymentHash}`);
    const status = invoiceState[res.state] ?? "PENDING";
    return { status, preimage: status === "PAID" && res.r_preimage ? b64ToHex(res.r_preimage) : undefined };
  }

  /** Synchronous send with a hard fee limit enforced by LND's router. */
  async payInvoice({ bolt11, maxFeeSats }: { bolt11: string; maxFeeSats: number }): Promise<PaymentResult> {
    const res = await this.lnd.call<{
      payment_error?: string;
      payment_preimage?: string;
      payment_route?: { total_fees?: string };
    }>("POST", "/v1/channels/transactions", { payment_request: bolt11, fee_limit: { fixed: String(maxFeeSats) } });

    if (res.payment_error) {
      return /already paid|invoice is already paid/i.test(res.payment_error)
        ? { status: "ALREADY_PAID" }
        : { status: "FAILED", reason: res.payment_error };
    }
    return {
      status: "SUCCEEDED",
      preimage: res.payment_preimage ? b64ToHex(res.payment_preimage) : undefined,
      feeSats: Number(res.payment_route?.total_fees ?? 0),
    };
  }

  async getBalanceSats() {
    const res = await this.lnd.call<{ local_balance?: { sat?: string } }>("GET", "/v1/balance/channels");
    return Number(res.local_balance?.sat ?? 0);
  }
}
