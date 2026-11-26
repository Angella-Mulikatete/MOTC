import type { Side } from "@/core/trade/types";
import type { SettingsRepository, SideStatus } from "@/server/admin/settings-repository";
import type { OpsAlerts } from "@/server/ops/ops-alerts";
import type { OrderRepository } from "@/server/orders/order-repository";

/** Actor recorded on pauses this breaker makes. Only an operator lifts them. */
export const BREAKER_ACTOR = "system:breaker";

interface Deps {
  orders: Pick<OrderRepository, "countPayoutFailures">;
  settings: SettingsRepository;
  alerts: OpsAlerts;
  /** This many payouts sent to review within the window pause the side. */
  threshold: number;
  windowMs: number;
  now?: () => number;
}

/**
 * Circuit breaker (flow doc, money controls): when payouts on a side keep failing
 * (PAYING_OUT → NEEDS_REVIEW by the system), stop taking new trades on that side.
 * Failures before the side was last resumed don't count, so a resume isn't undone
 * a minute later by the failures that caused the pause.
 */
export class PayoutFailureBreaker {
  private readonly now: () => number;

  constructor(private readonly deps: Deps) {
    this.now = deps.now ?? Date.now;
  }

  async check(): Promise<Record<Side, number>> {
    const now = this.now();
    const trading = await this.deps.settings.getTrading();
    const counts = { buy: 0, sell: 0 };
    for (const side of ["buy", "sell"] as const) {
      const status = trading[side];
      if (status.paused) continue;
      counts[side] = await this.deps.orders.countPayoutFailures(side, new Date(Math.max(now - this.deps.windowMs, resumedAt(status))));
      if (counts[side] < this.deps.threshold) continue;

      const minutes = Math.round(this.deps.windowMs / 60_000);
      const reason = `${counts[side]} payouts failed in the last ${minutes} min`;
      await this.deps.settings.setSide(side, { paused: true, reason, by: BREAKER_ACTOR, at: new Date(now).toISOString() }, BREAKER_ACTOR);
      await this.deps.alerts.notify({ level: "critical", source: "breaker", message: `${side} paused: ${reason}` });
    }
    return counts;
  }
}

const resumedAt = (status: SideStatus) => (status.at ? Date.parse(status.at) : 0);
