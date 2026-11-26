import type { FindingKind } from "@/server/reconciliation/finding-repository";

export const FINDING_LABEL: Record<FindingKind, string> = {
  paid_not_progressed: "Customer paid, order didn't move",
  payout_sent_order_open: "Payout sent, order still open",
  completed_payment_unconfirmed: "Completed, payment unconfirmed",
  completed_payout_unconfirmed: "Completed, payout unconfirmed",
};

const SYSTEM_ACTORS: Record<string, string> = {
  "system:treasury": "Treasury check (automatic)",
  "system:reconcile": "Reconciliation (automatic)",
};

/** Who changed something, in words: automatic jobs are named, admins shown by email. */
export const actorLabel = (by?: string) => (by ? (SYSTEM_ACTORS[by] ?? by.replace(/^admin:/, "")) : "—");
