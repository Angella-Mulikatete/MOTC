import type { Side } from "@/core/trade/types";

/**
 * What the reconcile job can find. Each compares what the provider says happened with
 * the order's status:
 *  - paid_not_progressed: the customer's payment landed, but the order expired, failed or stalled
 *  - payout_sent_order_open: our payout went through, but the order isn't completed
 *  - completed_payment_unconfirmed: completed, but the provider doesn't confirm the customer paid
 *  - completed_payout_unconfirmed: completed, but the payout isn't confirmed
 */
export const FINDING_KINDS = ["paid_not_progressed", "payout_sent_order_open", "completed_payment_unconfirmed", "completed_payout_unconfirmed"] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

export interface NewFinding {
  orderRef: string;
  side: Side;
  kind: FindingKind;
  detail: string;
}

export interface Finding extends NewFinding {
  id: string;
  foundAt: string;
  lastSeenAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolution?: string;
}

export interface FindingRepository {
  /** Opens a finding, or bumps last_seen_at on the open one for the same order and kind. True if new. */
  record(finding: NewFinding, at: Date): Promise<boolean>;
  /** Open findings newest first, or the most recently resolved ones. */
  list(query: { open: boolean; limit?: number }): Promise<Finding[]>;
  listForOrder(orderRef: string): Promise<Finding[]>;
  /** False if there is no such open finding. */
  resolve(id: string, by: string, resolution: string, at: Date): Promise<boolean>;
  countOpen(side: Side): Promise<number>;
}

export class InMemoryFindingRepository implements FindingRepository {
  readonly findings: Finding[] = [];

  async record(finding: NewFinding, at: Date) {
    const open = this.findings.find((f) => !f.resolvedAt && f.orderRef === finding.orderRef && f.kind === finding.kind);
    if (open) {
      open.lastSeenAt = at.toISOString();
      return false;
    }
    this.findings.push({ ...finding, id: crypto.randomUUID(), foundAt: at.toISOString(), lastSeenAt: at.toISOString() });
    return true;
  }

  async list({ open, limit = 100 }: { open: boolean; limit?: number }) {
    return this.findings
      .filter((f) => !f.resolvedAt === open)
      .sort((a, b) => (open ? b.foundAt.localeCompare(a.foundAt) : b.resolvedAt!.localeCompare(a.resolvedAt!)))
      .slice(0, limit)
      .map((f) => ({ ...f }));
  }

  async listForOrder(orderRef: string) {
    return this.findings.filter((f) => f.orderRef === orderRef).map((f) => ({ ...f }));
  }

  async resolve(id: string, by: string, resolution: string, at: Date) {
    const finding = this.findings.find((f) => f.id === id && !f.resolvedAt);
    if (!finding) return false;
    Object.assign(finding, { resolvedAt: at.toISOString(), resolvedBy: by, resolution });
    return true;
  }

  async countOpen(side: Side) {
    return this.findings.filter((f) => !f.resolvedAt && f.side === side).length;
  }
}
