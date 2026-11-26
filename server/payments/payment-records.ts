import type { Network } from "@/core/trade/types";
import type { MomoStatus } from "@/server/providers/momo/mobile-money-provider";

export interface MomoTxRecord {
  orderRef: string;
  direction: "collect" | "payout";
  network: Network;
  providerRef: string;
  amountUgx: number;
  status: MomoStatus;
  providerTxId?: string;
  reason?: string;
}

export interface LnPaymentRecord {
  orderRef: string;
  bolt11: string;
  paymentHash: string;
  amountSats: number;
  status: "PENDING" | "SUCCEEDED" | "FAILED";
  attempts: number;
  feeSats?: number;
  preimage?: string;
  lastError?: string;
}

/** Persistence port for the money legs of an order (doc tables: momo_transactions, ln_payments). */
export interface PaymentRecordRepository {
  /** Upsert by providerRef. */
  saveMomo(record: MomoTxRecord): Promise<void>;
  /** The latest record for this order and direction (a retried payout adds a new one). */
  findMomoFor(orderRef: string, direction: MomoTxRecord["direction"]): Promise<MomoTxRecord | undefined>;
  /** Upsert by orderRef (one payout per order). */
  saveLnPayment(record: LnPaymentRecord): Promise<void>;
  findLnPayment(orderRef: string): Promise<LnPaymentRecord | undefined>;
  markInvoiceSettled(paymentHash: string, at: Date): Promise<void>;
}

export class InMemoryPaymentRecordRepository implements PaymentRecordRepository {
  readonly momo = new Map<string, MomoTxRecord>();
  readonly ln = new Map<string, LnPaymentRecord>();
  readonly settledInvoices = new Map<string, Date>();

  async saveMomo(record: MomoTxRecord) {
    this.momo.set(record.providerRef, { ...record });
  }

  async findMomoFor(orderRef: string, direction: MomoTxRecord["direction"]) {
    return [...this.momo.values()].reverse().find((r) => r.orderRef === orderRef && r.direction === direction);
  }

  async saveLnPayment(record: LnPaymentRecord) {
    this.ln.set(record.orderRef, { ...record });
  }

  async findLnPayment(orderRef: string) {
    return this.ln.get(orderRef);
  }

  async markInvoiceSettled(paymentHash: string, at: Date) {
    this.settledInvoices.set(paymentHash, at);
  }
}
