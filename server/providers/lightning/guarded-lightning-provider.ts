import { decodeBolt11 } from "./bolt11";
import type { LightningProvider, PaymentResult } from "./lightning-provider";

export interface PayoutLimits {
  /** Largest single payout allowed; anything bigger is refused (the order goes to review). */
  maxPayoutSats: number;
  /** Routing fee ceiling as basis points of the payout… */
  feeCapBps: number;
  /** …but never below this many sats (small payouts still need some fee room). */
  minFeeCapSats: number;
}

/** Fee cap for a payout: max(minFeeCapSats, sats × feeCapBps). */
export const feeCapFor = (sats: number, limits: PayoutLimits) =>
  Math.max(limits.minFeeCapSats, Math.ceil((sats * limits.feeCapBps) / 10_000));

/**
 * Decorator that enforces payout limits in front of any provider, whatever the caller asks:
 * amountless and over-cap invoices are refused, and the fee cap can only be tightened.
 */
export class GuardedLightningProvider implements LightningProvider {
  constructor(
    private readonly inner: LightningProvider,
    private readonly limits: PayoutLimits,
  ) {}

  get name() {
    return this.inner.name;
  }

  createInvoice(input: Parameters<LightningProvider["createInvoice"]>[0]) {
    return this.inner.createInvoice(input);
  }

  getInvoiceStatus(paymentHash: string) {
    return this.inner.getInvoiceStatus(paymentHash);
  }

  getBalanceSats() {
    return this.inner.getBalanceSats();
  }

  async payInvoice({ bolt11, maxFeeSats }: { bolt11: string; maxFeeSats: number }): Promise<PaymentResult> {
    const msat = decodeBolt11(bolt11).amountMsat;
    if (msat === undefined) return { status: "FAILED", reason: "amountless invoices are not paid" };
    const sats = Number(msat / BigInt(1000));
    if (sats > this.limits.maxPayoutSats) {
      return { status: "FAILED", reason: `payout ${sats} sats exceeds the ${this.limits.maxPayoutSats} sat limit` };
    }
    return this.inner.payInvoice({ bolt11, maxFeeSats: Math.min(maxFeeSats, feeCapFor(sats, this.limits)) });
  }
}
