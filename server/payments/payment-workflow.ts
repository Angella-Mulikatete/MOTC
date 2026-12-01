import type { Order } from "@/core/orders";
import type { Network } from "@/core/trade/types";
import type { JobScheduler } from "@/server/jobs/job-scheduler";
import type { OrderJob, PaymentJobName } from "@/server/jobs/order-jobs";
import type { LimitService } from "@/server/limits/limit-service";
import type { OrderService } from "@/server/orders/order-service";
import { ProviderError } from "@/server/providers/provider-error";
import { decodeBolt11 } from "@/server/providers/lightning/bolt11";
import { feeCapFor, type PayoutLimits } from "@/server/providers/lightning/guarded-lightning-provider";
import type { LightningAddressResolver } from "@/server/providers/lightning/lightning-address";
import type { LightningProvider } from "@/server/providers/lightning/lightning-provider";
import type { MobileMoneyProvider } from "@/server/providers/momo/mobile-money-provider";
import type { LnPaymentRecord, PaymentRecordRepository } from "./payment-records";

export interface WorkflowTiming {
  /** Delay between status polls. */
  pollMs: number;
  /** Keep polling a collection/invoice this long past the quote's expiry, to catch late payments. */
  lateGraceMs: number;
  /** Give up on an unconfirmed payout after this many polls (then NEEDS_REVIEW). */
  maxPayoutPolls: number;
}

export const DEFAULT_TIMING: WorkflowTiming = { pollMs: 5_000, lateGraceMs: 10 * 60_000, maxPayoutPolls: 120 };

/**
 * Attempt number of a callback-triggered status query. Regular polls start at 1, so this
 * one gets its own job id (and repeated callbacks dedupe), and it never reschedules itself.
 */
const CALLBACK_ATTEMPT = 0;

interface Deps {
  orders: OrderService;
  records: PaymentRecordRepository;
  lightning: LightningProvider;
  resolver: Pick<LightningAddressResolver, "invoiceFor">;
  momo: (network: Network) => MobileMoneyProvider;
  scheduler: JobScheduler;
  limits: PayoutLimits;
  /** Trading limits and the hourly desk payout cap, checked before a payout starts. */
  tradingLimits?: Pick<LimitService, "payoutHold">;
  timing?: WorkflowTiming;
  now?: () => number;
}

/**
 * The real money flow, one job per step. The desk always receives first, and only
 * moves an order when the provider confirms by status query (never on a callback alone).
 *
 *   buy:  collect-momo → confirm-collection → pay-lightning → COMPLETED
 *   sell: watch-invoice → pay-momo → confirm-transfer → COMPLETED
 *
 * Each step re-reads the order and acts only if it is in the status that step expects,
 * so duplicate or late jobs are harmless.
 */
export class PaymentWorkflow {
  private readonly timing: WorkflowTiming;
  private readonly now: () => number;

  constructor(private readonly deps: Deps) {
    this.timing = deps.timing ?? DEFAULT_TIMING;
    this.now = deps.now ?? Date.now;
  }

  /** Kicks off the flow for a freshly created order. */
  start(order: Order) {
    return order.side === "buy" ? this.schedule("collect-momo", order.ref, 0, 0) : this.schedule("watch-invoice", order.ref, 1);
  }

  /**
   * A provider callback is unauthenticated, so its body is never trusted: it only
   * queues an immediate status query for the order's pending MoMo leg.
   */
  async onMomoCallback(ref: string) {
    const order = await this.deps.orders.peek(ref);
    if (order?.side === "buy" && ["AWAITING_PAYMENT", "EXPIRED"].includes(order.status)) {
      await this.schedule("confirm-collection", ref, CALLBACK_ATTEMPT, 0);
    } else if (order?.side === "sell" && order.status === "PAYING_OUT") {
      await this.schedule("confirm-transfer", ref, CALLBACK_ATTEMPT, 0);
    }
  }

  /** Lightning callback (e.g. Blink receive.lightning): check the sell invoice now, without trusting the callback. */
  async onLightningCallback(ref: string) {
    const order = await this.deps.orders.peek(ref);
    if (order?.side === "sell" && ["AWAITING_PAYMENT", "EXPIRED"].includes(order.status)) {
      await this.schedule("watch-invoice", ref, CALLBACK_ATTEMPT, 0);
    }
  }

  /** Ops: send a NEEDS_REVIEW order's payout again. A leg that definitely failed is retried safely. */
  async retryPayout(ref: string, actor: string, reason: string) {
    const order = await this.deps.orders.advance(ref, "PAYING_OUT", reason, undefined, actor);
    await this.schedule(order.side === "buy" ? "pay-lightning" : "pay-momo", ref, 0, 0);
  }

  run(job: Extract<OrderJob, { name: PaymentJobName }>): Promise<void> {
    const steps: Record<PaymentJobName, (ref: string, attempt: number) => Promise<void>> = {
      "collect-momo": (ref) => this.collectMomo(ref),
      "confirm-collection": (ref, n) => this.confirmCollection(ref, n),
      "pay-lightning": (ref, n) => this.payLightning(ref, n),
      "watch-invoice": (ref, n) => this.watchInvoice(ref, n),
      "pay-momo": (ref) => this.payMomo(ref),
      "confirm-transfer": (ref, n) => this.confirmTransfer(ref, n),
    };
    return steps[job.name](job.ref, job.attempt);
  }

  // ── Buy ─────────────────────────────────────────────────────────────────────

  private async collectMomo(ref: string) {
    const order = await this.deps.orders.peek(ref);
    if (order?.status !== "AWAITING_PAYMENT") return;
    const amountUgx = order.quote.youPay.value;
    const { providerRef } = await this.deps.momo(order.network).requestToPay({ msisdn: order.msisdn, amountUgx, reference: ref });
    await this.deps.records.saveMomo({ orderRef: ref, direction: "collect", network: order.network, providerRef, amountUgx, status: "PENDING" });
    await this.schedule("confirm-collection", ref, 1);
  }

  private async confirmCollection(ref: string, attempt: number) {
    const order = await this.deps.orders.peek(ref);
    const record = await this.deps.records.findMomoFor(ref, "collect");
    if (!order || !record || !["AWAITING_PAYMENT", "EXPIRED"].includes(order.status)) return;

    const result = await this.deps.momo(order.network).getCollectionStatus(record.providerRef);
    await this.deps.records.saveMomo({ ...record, ...result });

    if (result.status === "SUCCESSFUL") {
      if (order.status === "EXPIRED") {
        await this.deps.orders.advance(ref, "NEEDS_REVIEW", "Mobile money received after the quote expired");
        return;
      }
      await this.deps.orders.advance(ref, "FUNDED", "Mobile money collection confirmed");
      await this.schedule("pay-lightning", ref, 0, 0);
    } else if (result.status === "FAILED") {
      if (order.status === "AWAITING_PAYMENT") await this.deps.orders.advance(ref, "FAILED", result.reason ?? "Collection failed");
    } else if (attempt !== CALLBACK_ATTEMPT && this.withinLateGrace(order)) {
      await this.schedule("confirm-collection", ref, attempt + 1);
    }
  }

  private async payLightning(ref: string, attempt: number) {
    let order = await this.deps.orders.peek(ref);
    if (order?.status === "FUNDED") {
      if (await this.heldByLimits(order)) return;
      order = await this.deps.orders.advance(ref, "PAYING_OUT", "Paying Lightning address");
    }
    if (order?.status !== "PAYING_OUT" || !order.lightningAddress) return;

    // Reuse the stored invoice unless the last attempt definitively failed (then it was never paid).
    const stored = await this.deps.records.findLnPayment(ref);
    const fresh = !stored || stored.status === "FAILED";
    if (fresh && !(await this.lightningFloatCovers(order))) return;
    const record = fresh ? await this.resolvePayout(order, stored?.attempts ?? 0) : stored;
    if (!record) return; // resolver refused: order already moved to review

    const result = await this.deps.lightning.payInvoice({ bolt11: record.bolt11, maxFeeSats: feeCapFor(record.amountSats, this.deps.limits) });
    const attempts = record.attempts + 1;

    if (result.status === "SUCCEEDED" || result.status === "ALREADY_PAID") {
      const preimage = result.status === "SUCCEEDED" ? result.preimage : record.preimage;
      const feeSats = result.status === "SUCCEEDED" ? result.feeSats : record.feeSats;
      await this.deps.records.saveLnPayment({ ...record, status: "SUCCEEDED", attempts, preimage, feeSats });
      await this.deps.orders.advance(ref, "COMPLETED", "Lightning payment settled", { preimage });
    } else if (result.status === "PENDING" && attempt < this.timing.maxPayoutPolls) {
      await this.deps.records.saveLnPayment({ ...record, attempts });
      await this.schedule("pay-lightning", ref, attempt + 1);
    } else {
      const reason = result.status === "FAILED" ? result.reason : "Lightning payment still unconfirmed";
      await this.deps.records.saveLnPayment({ ...record, status: result.status === "FAILED" ? "FAILED" : "PENDING", attempts, lastError: reason });
      await this.deps.orders.advance(ref, "NEEDS_REVIEW", `Lightning payout: ${reason}`);
    }
  }

  /** Resolves and stores a payout invoice; retries reuse it unless it definitively failed. */
  private async resolvePayout(order: Order, attempts: number): Promise<LnPaymentRecord | undefined> {
    try {
      const bolt11 = await this.deps.resolver.invoiceFor(order.lightningAddress!, order.quote.sats);
      const record: LnPaymentRecord = {
        orderRef: order.ref,
        bolt11,
        paymentHash: decodeBolt11(bolt11).paymentHash,
        amountSats: order.quote.sats,
        status: "PENDING",
        attempts,
      };
      await this.deps.records.saveLnPayment(record);
      return record;
    } catch (error) {
      if (error instanceof ProviderError && error.retryable) throw error; // let the job retry with backoff
      await this.deps.orders.advance(order.ref, "NEEDS_REVIEW", `Lightning address: ${(error as Error).message}`);
      return undefined;
    }
  }

  // ── Sell ────────────────────────────────────────────────────────────────────

  private async watchInvoice(ref: string, attempt: number) {
    const order = await this.deps.orders.peek(ref);
    if (!order?.invoice || !["AWAITING_PAYMENT", "EXPIRED"].includes(order.status)) return;

    const { status } = await this.deps.lightning.getInvoiceStatus(order.invoice.paymentHash);
    if (status === "PAID") {
      await this.deps.records.markInvoiceSettled(order.invoice.paymentHash, new Date(this.now()));
      if (order.status === "EXPIRED") {
        await this.deps.orders.advance(ref, "NEEDS_REVIEW", "Lightning invoice paid after the quote expired");
        return;
      }
      await this.deps.orders.advance(ref, "FUNDED", "Lightning invoice paid");
      await this.schedule("pay-momo", ref, 0, 0);
    } else if (status === "PENDING" && attempt !== CALLBACK_ATTEMPT && this.withinLateGrace(order)) {
      await this.schedule("watch-invoice", ref, attempt + 1);
    }
    // EXPIRED at the provider: the expire-order job moves the order.
  }

  private async payMomo(ref: string) {
    let order = await this.deps.orders.peek(ref);
    if (order?.status === "FUNDED") {
      if (await this.heldByLimits(order)) return;
      order = await this.deps.orders.advance(ref, "PAYING_OUT", "Sending mobile money");
    }
    if (order?.status !== "PAYING_OUT") return;

    const amountUgx = order.quote.youReceive.value;
    const existing = await this.deps.records.findMomoFor(ref, "payout");
    if (!existing || existing.status === "FAILED") {
      const momo = this.deps.momo(order.network);
      // Sandbox accounts can't be funded, so their balance says nothing about the payout.
      const balance = momo.sandbox ? Infinity : await momo.getPayoutBalanceUgx();
      if (balance < amountUgx) {
        await this.deps.orders.advance(ref, "NEEDS_REVIEW", `Mobile money float too low: payout ${amountUgx} UGX, balance ${balance} UGX`);
        return;
      }
      // Retrying a definite failure needs a fresh reference: the old one is spent at the provider.
      const reference = existing ? `${ref}-R${this.now().toString(36).toUpperCase()}` : ref;
      const { providerRef } = await this.deps.momo(order.network).transfer({ msisdn: order.msisdn, amountUgx, reference });
      await this.deps.records.saveMomo({ orderRef: ref, direction: "payout", network: order.network, providerRef, amountUgx, status: "PENDING" });
    }
    await this.schedule("confirm-transfer", ref, 1);
  }

  private async confirmTransfer(ref: string, attempt: number) {
    const order = await this.deps.orders.peek(ref);
    const record = await this.deps.records.findMomoFor(ref, "payout");
    if (order?.status !== "PAYING_OUT" || !record) return;

    const result = await this.deps.momo(order.network).getTransferStatus(record.providerRef);
    await this.deps.records.saveMomo({ ...record, ...result });

    if (result.status === "SUCCESSFUL") {
      await this.deps.orders.advance(ref, "COMPLETED", "Mobile money payout confirmed");
    } else if (result.status === "FAILED") {
      await this.deps.orders.advance(ref, "NEEDS_REVIEW", `Mobile money payout failed: ${result.reason ?? "unknown reason"}`);
    } else if (attempt === CALLBACK_ATTEMPT) {
      // the regular polling chain is still running
    } else if (attempt < this.timing.maxPayoutPolls) {
      await this.schedule("confirm-transfer", ref, attempt + 1);
    } else {
      await this.deps.orders.advance(ref, "NEEDS_REVIEW", "Mobile money payout still unconfirmed");
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  /** Payout preflight: limits. Ops retries (NEEDS_REVIEW → PAYING_OUT) skip this; the operator decided. */
  private async heldByLimits(order: Order) {
    const reason = await this.deps.tradingLimits?.payoutHold(order);
    if (reason) await this.deps.orders.advance(order.ref, "NEEDS_REVIEW", reason);
    return !!reason;
  }

  /** Payout preflight: nothing is sent on a guess. A float that can't cover it sends the order to review. */
  private async lightningFloatCovers(order: Order) {
    const needed = order.quote.sats + feeCapFor(order.quote.sats, this.deps.limits);
    const balance = await this.deps.lightning.getBalanceSats();
    if (balance >= needed) return true;
    await this.deps.orders.advance(order.ref, "NEEDS_REVIEW", `Lightning float too low: payout needs up to ${needed} sats, balance ${balance} sats`);
    return false;
  }

  private withinLateGrace(order: Order) {
    return this.now() < Date.parse(order.quote.expiresAt) + this.timing.lateGraceMs;
  }

  private schedule(name: PaymentJobName, ref: string, attempt: number, delayMs = this.timing.pollMs) {
    return this.deps.scheduler.schedule({ name, ref, attempt }, delayMs);
  }
}
