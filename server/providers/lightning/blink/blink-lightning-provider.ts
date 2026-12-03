import type { LightningInvoice } from "@/core/orders";
import type { InvoiceStatus, LightningProvider, PaymentResult } from "../lightning-provider";
import { assertNoPayloadErrors, type BlinkClient } from "./blink-client";
import { BALANCE, FEE_PROBE, INVOICE_CREATE, INVOICE_STATUS, PAYMENT_SEND } from "./blink-queries";

type Errors = { message: string }[];

/**
 * Blink accepts only /^[a-z0-9_-]{1,100}$/ as an invoice externalId (lowercase only, although its
 * error message doesn't say so), so "MOTC-7KQ2X9" goes as "motc-7kq2x9". Callbacks are matched by
 * payment hash, and orderRefFrom() upper-cases anything read back.
 */
export const toBlinkExternalId = (id: string) => id.toLowerCase();

/** Hosted Lightning wallet (v1 production backend). All amounts are sats on the BTC wallet. */
export class BlinkLightningProvider implements LightningProvider {
  readonly name = "blink";

  constructor(private readonly client: BlinkClient) {}

  async createInvoice({ sats, memo, expiresAt, externalId }: { sats: number; memo: string; expiresAt: Date; externalId: string }) {
    const expiresIn = Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 60_000));
    const { lnInvoiceCreate } = await this.client.request<{
      lnInvoiceCreate: { errors: Errors; invoice: { paymentRequest: string; paymentHash: string; satoshis: number } | null };
    }>(INVOICE_CREATE, { input: { walletId: this.client.walletId, amount: sats, memo, expiresIn, externalId: toBlinkExternalId(externalId) } });
    assertNoPayloadErrors(lnInvoiceCreate.errors, "lnInvoiceCreate");

    const invoice = lnInvoiceCreate.invoice!;
    return {
      bolt11: invoice.paymentRequest,
      paymentHash: invoice.paymentHash,
      // Blink rounds expiry to whole minutes; report what the invoice really carries.
      expiresAt: new Date(Date.now() + expiresIn * 60_000).toISOString(),
    } satisfies LightningInvoice;
  }

  async getInvoiceStatus(paymentHash: string) {
    // Returns LnInvoicePaymentStatus directly (no payload `errors`); failures surface as top-level errors.
    const { lnInvoicePaymentStatusByHash: r } = await this.client.request<{
      lnInvoicePaymentStatusByHash: { status: InvoiceStatus; paymentPreimage: string | null };
    }>(INVOICE_STATUS, { input: { paymentHash } });
    return { status: r.status, preimage: r.paymentPreimage ?? undefined };
  }

  /** Probes the fee first and refuses to pay above the cap (Blink's send has no fee-limit input). */
  async payInvoice({ bolt11, maxFeeSats }: { bolt11: string; maxFeeSats: number }): Promise<PaymentResult> {
    const input = { walletId: this.client.walletId, paymentRequest: bolt11 };

    const { lnInvoiceFeeProbe: probe } = await this.client.request<{ lnInvoiceFeeProbe: { amount: number | null; errors: Errors } }>(
      FEE_PROBE,
      { input },
    );
    if (probe.errors?.length) return { status: "FAILED", reason: `fee probe: ${probe.errors.map((e) => e.message).join("; ")}` };
    if ((probe.amount ?? 0) > maxFeeSats) return { status: "FAILED", reason: `routing fee ${probe.amount} sats exceeds cap ${maxFeeSats}` };

    const { lnInvoicePaymentSend: send } = await this.client.request<{
      lnInvoicePaymentSend: {
        status: "SUCCESS" | "PENDING" | "ALREADY_PAID" | "FAILURE";
        errors: Errors;
        transaction: { settlementFee: number; settlementVia: { preImage?: string | null } } | null;
      };
    }>(PAYMENT_SEND, { input });

    switch (send.status) {
      case "SUCCESS":
        return {
          status: "SUCCEEDED",
          preimage: send.transaction?.settlementVia.preImage ?? undefined,
          feeSats: Math.abs(send.transaction?.settlementFee ?? 0),
        };
      case "PENDING":
        return { status: "PENDING" };
      case "ALREADY_PAID":
        return { status: "ALREADY_PAID" };
      default:
        return { status: "FAILED", reason: send.errors?.map((e) => e.message).join("; ") || "payment failed" };
    }
  }

  async getBalanceSats() {
    const { me } = await this.client.request<{
      me: { defaultAccount: { wallets: { id: string; walletCurrency: string; balance: number }[] } };
    }>(BALANCE);
    const wallet = me.defaultAccount.wallets.find((w) => w.id === this.client.walletId);
    if (!wallet || wallet.walletCurrency !== "BTC") throw new Error(`Blink wallet ${this.client.walletId} is not a BTC wallet on this account`);
    return wallet.balance;
  }
}
