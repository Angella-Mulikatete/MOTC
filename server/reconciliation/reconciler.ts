import { canTransition, type Order, type OrderStatus } from "@/core/orders";
import type { Network, Side } from "@/core/trade/types";
import type { SettingsRepository } from "@/server/admin/settings-repository";
import type { OpsAlerts } from "@/server/ops/ops-alerts";
import type { OrderRepository } from "@/server/orders/order-repository";
import type { OrderService } from "@/server/orders/order-service";
import type { PaymentRecordRepository } from "@/server/payments/payment-records";
import type { LightningProvider } from "@/server/providers/lightning/lightning-provider";
import type { MobileMoneyProvider } from "@/server/providers/momo/mobile-money-provider";
import type { FindingRepository, NewFinding } from "./finding-repository";

/** Actor recorded on changes this job makes. */
export const RECONCILE_ACTOR = "system:reconcile";

/** Statuses worth checking. QUOTED never moved money; NEEDS_REVIEW and REFUNDED are already with a human. */
const CHECKED: OrderStatus[] = ["AWAITING_PAYMENT", "FUNDED", "PAYING_OUT", "COMPLETED", "EXPIRED", "FAILED"];
const IN_FLIGHT: OrderStatus[] = ["AWAITING_PAYMENT", "FUNDED", "PAYING_OUT"];

export interface ReconcileOptions {
  /** How far back to look (by last change). */
  windowMs: number;
  limit?: number;
}

export interface ReconcileSummary {
  checked: number;
  newFindings: number;
  /** Orders that couldn't be checked because a provider call failed (tried again next run). */
  errors: number;
}

interface Deps {
  orders: Pick<OrderRepository, "list">;
  service: Pick<OrderService, "peek" | "advance">;
  records: PaymentRecordRepository;
  lightning: Pick<LightningProvider, "getInvoiceStatus">;
  momo: (network: Network) => Pick<MobileMoneyProvider, "getCollectionStatus" | "getTransferStatus">;
  findings: FindingRepository;
  settings: SettingsRepository;
  alerts: OpsAlerts;
  /** Open findings on one side that pause it (circuit breaker). */
  pauseAfter: number;
  /** In-flight orders younger than this are left to their own polling jobs. */
  staleAfterMs: number;
  now?: () => number;
}

/** What the providers say actually happened to the money. */
interface Facts {
  /** The customer's payment to the desk (MoMo collection, or sell invoice paid). */
  paidIn: boolean;
  paidInVia: string;
  /** The desk's payout (Lightning payment, or MoMo transfer). */
  paidOut: boolean;
  paidOutVia: string;
}

/**
 * reconcile job: re-asks the providers what happened to each recent order's money and
 * compares that with the order's status. A mismatch is stored as a finding and, where the
 * state machine allows, the order moves to NEEDS_REVIEW so it lands in the ops queue.
 * Nothing is paid or refunded here; humans resolve findings from the console.
 *
 * Lightning payouts have no provider status query yet, so their side of the check uses
 * our own payout record.
 */
export class Reconciler {
  private readonly now: () => number;

  constructor(private readonly deps: Deps) {
    this.now = deps.now ?? Date.now;
  }

  async run({ windowMs, limit = 1_000 }: ReconcileOptions): Promise<ReconcileSummary> {
    const now = this.now();
    const summaries = await this.deps.orders.list({ statuses: CHECKED, updatedAfter: new Date(now - windowMs), limit });
    const due = summaries.filter((o) => !IN_FLIGHT.includes(o.status) || now - Date.parse(o.updatedAt) >= this.deps.staleAfterMs);

    const summary: ReconcileSummary = { checked: 0, newFindings: 0, errors: 0 };
    for (const { ref } of due) {
      try {
        const order = await this.deps.service.peek(ref);
        if (!order || !CHECKED.includes(order.status)) continue;
        const facts = await this.facts(order);
        summary.checked++;
        for (const finding of mismatches(order, facts)) {
          if (await this.deps.findings.record(finding, new Date(now))) {
            summary.newFindings++;
            await this.flag(order, finding);
          }
        }
      } catch (error) {
        summary.errors++;
        await this.deps.alerts.notify({ level: "warning", source: "reconcile", message: `${ref} not checked: ${(error as Error).message}` });
      }
    }
    await this.tripBreakers();
    return summary;
  }

  private async facts(order: Order): Promise<Facts> {
    const { records, lightning } = this.deps;
    const momo = this.deps.momo(order.network);
    const net = order.network.toUpperCase();

    if (order.side === "buy") {
      const collection = await records.findMomoFor(order.ref, "collect");
      const collected = collection ? (await momo.getCollectionStatus(collection.providerRef)).status : "NONE";
      const payout = await records.findLnPayment(order.ref);
      return {
        paidIn: collected === "SUCCESSFUL",
        paidInVia: `${net} collection ${collected}`,
        paidOut: payout?.status === "SUCCEEDED",
        paidOutVia: `Lightning payout ${payout?.status ?? "NONE"} (our record)`,
      };
    }
    const invoice = order.invoice ? (await lightning.getInvoiceStatus(order.invoice.paymentHash)).status : "NONE";
    const transfer = await records.findMomoFor(order.ref, "payout");
    const sent = transfer ? (await momo.getTransferStatus(transfer.providerRef)).status : "NONE";
    return {
      paidIn: invoice === "PAID",
      paidInVia: `Lightning invoice ${invoice}`,
      paidOut: sent === "SUCCESSFUL",
      paidOutVia: `${net} payout ${sent}`,
    };
  }

  /** Moves the order into the review queue when it can go there (COMPLETED and FAILED are final). */
  private async flag(order: Order, finding: NewFinding) {
    await this.deps.alerts.notify({ level: "critical", source: "reconcile", message: `${order.ref}: ${finding.detail}` });
    if (canTransition(order.status, "NEEDS_REVIEW")) {
      await this.deps.service.advance(order.ref, "NEEDS_REVIEW", `Reconciliation: ${finding.detail}`, undefined, RECONCILE_ACTOR);
    }
  }

  /** Circuit breaker: too many open findings on a side pauses it until an operator looks. */
  private async tripBreakers() {
    const trading = await this.deps.settings.getTrading();
    for (const side of ["buy", "sell"] as Side[]) {
      const open = await this.deps.findings.countOpen(side);
      if (open < this.deps.pauseAfter || trading[side].paused) continue;
      const reason = `${open} unresolved reconciliation findings`;
      await this.deps.settings.setSide(side, { paused: true, reason, by: RECONCILE_ACTOR, at: new Date(this.now()).toISOString() }, RECONCILE_ACTOR);
      await this.deps.alerts.notify({ level: "critical", source: "reconcile", message: `${side} paused: ${reason}` });
    }
  }
}

/** The rules: money that moved must match the order's status, and a completed order needs both legs. */
export function mismatches(order: Order, f: Facts): NewFinding[] {
  const base = { orderRef: order.ref, side: order.side };
  const found: NewFinding[] = [];
  const { status } = order;

  if (status === "COMPLETED") {
    if (!f.paidIn) found.push({ ...base, kind: "completed_payment_unconfirmed", detail: `Order is COMPLETED but ${f.paidInVia}` });
    if (!f.paidOut) found.push({ ...base, kind: "completed_payout_unconfirmed", detail: `Order is COMPLETED but ${f.paidOutVia}` });
    return found;
  }
  if (f.paidOut) {
    found.push({ ...base, kind: "payout_sent_order_open", detail: `${f.paidOutVia}, but order is ${status}` });
  } else if (f.paidIn && (status === "AWAITING_PAYMENT" || status === "EXPIRED" || status === "FAILED")) {
    found.push({ ...base, kind: "paid_not_progressed", detail: `${f.paidInVia}, but order is ${status}` });
  }
  return found;
}
