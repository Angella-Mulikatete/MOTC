import { DAY_MS, DEFAULT_LIMITS, effectiveLimits, HOUR_MS, MONTH_MS, orderProblem, tradeSizeProblem, type SideLimits, type TradeLimits } from "@/core/limits";
import type { Order } from "@/core/orders";
import type { Side } from "@/core/trade/types";
import { formatNumber } from "@/lib/format";
import { HttpError } from "@/server/lib/http";
import type { OrderRepository } from "@/server/orders/order-repository";
import type { LimitRepository } from "./limit-repository";

interface Deps {
  limits: LimitRepository;
  orders: Pick<OrderRepository, "usage" | "payoutValueSince">;
  now?: () => number;
}

/**
 * Enforces trading limits (flow doc: limits, money controls):
 *  - quote: per-trade size against the global limits (the number isn't known yet)
 *  - order: size plus the number's daily / 30-day totals, with any per-number override
 *  - payout preflight: per-trade maximum again (limits may have changed) and the desk-wide hourly cap
 */
export class LimitService {
  private readonly now: () => number;

  constructor(private readonly deps: Deps) {
    this.now = deps.now ?? Date.now;
  }

  async global(side: Side): Promise<SideLimits> {
    const stored = await this.deps.limits.getGlobal(side);
    if (!stored) return DEFAULT_LIMITS[side];
    const { minUgx, maxUgx, dailyMaxUgx, monthlyMaxUgx, hourlyPayoutMaxUgx } = stored;
    return { minUgx, maxUgx, dailyMaxUgx, monthlyMaxUgx, hourlyPayoutMaxUgx };
  }

  async forNumber(side: Side, msisdn: string): Promise<TradeLimits> {
    const [global, override] = await Promise.all([this.global(side), this.deps.limits.getOverride(msisdn, side)]);
    return effectiveLimits(global, override);
  }

  async checkQuote(side: Side, valueUgx: number) {
    const problem = tradeSizeProblem(await this.global(side), valueUgx);
    if (problem) throw new HttpError(422, problem);
  }

  /** Not atomic with the insert: two simultaneous orders from one number can both pass (the payout cap still bounds the desk). */
  async checkOrder(side: Side, msisdn: string, valueUgx: number) {
    const now = this.now();
    const [limits, used] = await Promise.all([
      this.forNumber(side, msisdn),
      this.deps.orders.usage(msisdn, side, { day: new Date(now - DAY_MS), month: new Date(now - MONTH_MS) }),
    ]);
    const problem = orderProblem(limits, valueUgx, used);
    if (problem) throw new HttpError(422, problem);
  }

  /** Why this order's payout must wait for a human, or undefined to go ahead. */
  async payoutHold(order: Order): Promise<string | undefined> {
    const value = order.quote.valueUgx;
    const [limits, global, paidThisHour] = await Promise.all([
      this.forNumber(order.side, order.msisdn),
      this.global(order.side),
      this.deps.orders.payoutValueSince(order.side, new Date(this.now() - HOUR_MS)),
    ]);
    if (value > limits.maxUgx) return `Limits: ${formatNumber(value)} UGX is above this number's per-trade maximum of ${formatNumber(limits.maxUgx)} UGX`;
    if (paidThisHour + value > global.hourlyPayoutMaxUgx) {
      return `Limits: hourly ${order.side} payout cap reached (${formatNumber(paidThisHour)} of ${formatNumber(global.hourlyPayoutMaxUgx)} UGX paid out in the last hour)`;
    }
    return undefined;
  }
}
