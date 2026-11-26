import type { PayoutFailureBreaker } from "@/server/breaker/payout-failure-breaker";
import type { Reconciler } from "@/server/reconciliation/reconciler";
import type { TreasuryService } from "@/server/treasury/treasury-service";
import type { OpsJob } from "./ops-jobs";

const HOUR = 3_600_000;

/** Runs one scheduled ops job and returns a one-line summary for the worker log. */
export function createOpsJobHandler(deps: {
  treasury: Pick<TreasuryService, "check">;
  reconciler: Pick<Reconciler, "run">;
  breaker: Pick<PayoutFailureBreaker, "check">;
}) {
  return async (job: OpsJob): Promise<string> => {
    if (job.name === "treasury-check") {
      const { readings } = await deps.treasury.check();
      return readings.map((r) => `${r.account}=${r.balance ?? "?"}${r.low ? " LOW" : ""}`).join(" ");
    }
    if (job.name === "breaker-check") {
      const { buy, sell } = await deps.breaker.check();
      return `payout failures in window: buy=${buy} sell=${sell}`;
    }
    const { checked, newFindings, errors } = await deps.reconciler.run({ windowMs: job.windowHours * HOUR });
    return `${job.windowHours}h window: ${checked} checked, ${newFindings} new findings, ${errors} errors`;
  };
}
