import { and, desc, eq, isNull } from "drizzle-orm";
import type { LnPaymentRecord, MomoTxRecord, PaymentRecordRepository } from "@/server/payments/payment-records";
import type { Db } from "../client";
import { lnInvoices, lnPayments, momoTransactions, orders } from "../schema";

const opt = <T>(v: T | null) => v ?? undefined;

export class DrizzlePaymentRecordRepository implements PaymentRecordRepository {
  constructor(private readonly db: Db) {}

  private async orderId(ref: string) {
    const [row] = await this.db.select({ id: orders.id }).from(orders).where(eq(orders.ref, ref)).limit(1);
    if (!row) throw new Error(`Order ${ref} not found`);
    return row.id;
  }

  async saveMomo(r: MomoTxRecord) {
    const values = {
      orderId: await this.orderId(r.orderRef),
      direction: r.direction,
      network: r.network,
      providerRef: r.providerRef,
      amountUgx: r.amountUgx,
      status: r.status,
      providerTxId: r.providerTxId,
      reason: r.reason,
    };
    await this.db
      .insert(momoTransactions)
      .values(values)
      .onConflictDoUpdate({
        target: momoTransactions.providerRef,
        set: { status: r.status, providerTxId: r.providerTxId, reason: r.reason, updatedAt: new Date() },
      });
  }

  async findMomoFor(orderRef: string, direction: MomoTxRecord["direction"]) {
    const [row] = await this.db
      .select({ tx: momoTransactions, ref: orders.ref })
      .from(momoTransactions)
      .innerJoin(orders, eq(orders.id, momoTransactions.orderId))
      .where(and(eq(orders.ref, orderRef), eq(momoTransactions.direction, direction)))
      .orderBy(desc(momoTransactions.createdAt))
      .limit(1);
    if (!row) return undefined;
    const { tx } = row;
    return {
      orderRef: row.ref,
      direction: tx.direction,
      network: tx.network,
      providerRef: tx.providerRef,
      amountUgx: tx.amountUgx,
      status: tx.status,
      providerTxId: opt(tx.providerTxId),
      reason: opt(tx.reason),
    } satisfies MomoTxRecord;
  }

  async saveLnPayment(r: LnPaymentRecord) {
    const mutable = {
      status: r.status,
      attempts: r.attempts,
      feeSats: r.feeSats,
      preimage: r.preimage,
      lastError: r.lastError,
      updatedAt: new Date(),
    };
    await this.db
      .insert(lnPayments)
      .values({ orderId: await this.orderId(r.orderRef), bolt11: r.bolt11, paymentHash: r.paymentHash, amountSats: r.amountSats, ...mutable })
      // A fresh invoice after a definite failure replaces the old one (the workflow only does that then).
      .onConflictDoUpdate({
        target: lnPayments.orderId,
        set: { ...mutable, bolt11: r.bolt11, paymentHash: r.paymentHash, amountSats: r.amountSats },
      });
  }

  async findLnPayment(orderRef: string) {
    const [row] = await this.db
      .select({ p: lnPayments })
      .from(lnPayments)
      .innerJoin(orders, eq(orders.id, lnPayments.orderId))
      .where(eq(orders.ref, orderRef))
      .limit(1);
    if (!row) return undefined;
    const { p } = row;
    return {
      orderRef,
      bolt11: p.bolt11,
      paymentHash: p.paymentHash,
      amountSats: p.amountSats,
      status: p.status,
      attempts: p.attempts,
      feeSats: opt(p.feeSats),
      preimage: opt(p.preimage),
      lastError: opt(p.lastError),
    } satisfies LnPaymentRecord;
  }

  async markInvoiceSettled(paymentHash: string, at: Date) {
    await this.db
      .update(lnInvoices)
      .set({ settledAt: at })
      .where(and(eq(lnInvoices.paymentHash, paymentHash), isNull(lnInvoices.settledAt)));
  }
}
