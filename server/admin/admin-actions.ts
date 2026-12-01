import { effectiveLimits, invalidLimits, type LimitOverride, type SideLimits } from "@/core/limits";
import { toInternationalMsisdn } from "@/core/trade/msisdn";
import type { Side } from "@/core/trade/types";
import { isUgandanMsisdn } from "@/core/trade/validation";
import { HttpError } from "@/server/lib/http";
import type { LimitRepository } from "@/server/limits/limit-repository";
import type { LimitService } from "@/server/limits/limit-service";
import type { OrderService } from "@/server/orders/order-service";
import { maskMsisdn } from "@/server/orders/to-public-order";
import type { PaymentWorkflow } from "@/server/payments/payment-workflow";
import type { FindingRepository } from "@/server/reconciliation/finding-repository";
import type { AdminUser } from "./admin-user-repository";
import type { SettingsRepository } from "./settings-repository";

const MIN_REASON = 5;

const actorOf = (admin: AdminUser) => `admin:${admin.email}`;

/** Money-affecting ops actions. Every one needs an operator and a written reason, and is audited. */
export class AdminActions {
  constructor(
    private readonly deps: {
      orders: OrderService;
      workflow: Pick<PaymentWorkflow, "retryPayout">;
      settings: SettingsRepository;
      findings: Pick<FindingRepository, "resolve">;
      limits: LimitRepository;
      limitService: Pick<LimitService, "global">;
    },
  ) {}

  async retryPayout(admin: AdminUser, ref: string, reason: string) {
    this.authorize(admin, reason);
    return this.deps.workflow.retryPayout(ref, actorOf(admin), reason.trim());
  }

  async markRefunded(admin: AdminUser, ref: string, reason: string) {
    this.authorize(admin, reason);
    return this.deps.orders.advance(ref, "REFUNDED", reason.trim(), undefined, actorOf(admin));
  }

  async markFailed(admin: AdminUser, ref: string, reason: string) {
    this.authorize(admin, reason);
    return this.deps.orders.advance(ref, "FAILED", reason.trim(), undefined, actorOf(admin));
  }

  async setTradingPaused(admin: AdminUser, side: Side, paused: boolean, reason: string) {
    this.authorize(admin, reason);
    const at = new Date().toISOString();
    const entry = paused ? { paused, reason: reason.trim(), by: admin.email, at } : { paused: false, by: admin.email, at };
    await this.deps.settings.setSide(side, entry, actorOf(admin));
  }

  /** Closes a reconciliation finding. Any money fix (refund, retry) is a separate, audited order action. */
  async resolveFinding(admin: AdminUser, id: string, reason: string) {
    this.authorize(admin, reason);
    const resolved = await this.deps.findings.resolve(id, actorOf(admin), reason.trim(), new Date());
    if (!resolved) throw new HttpError(404, "That finding is already resolved");
  }

  async setGlobalLimits(admin: AdminUser, side: Side, limits: SideLimits, reason: string) {
    this.authorize(admin, reason);
    const problem = invalidLimits(limits) ?? (limits.hourlyPayoutMaxUgx < limits.maxUgx ? "The hourly payout cap can't be below the per-trade maximum" : undefined);
    if (problem) throw new HttpError(422, problem);
    await this.deps.limits.setGlobal(side, limits, { reason: reason.trim(), updatedBy: actorOf(admin) });
  }

  /** Custom limits for one number (raise for a trusted trader, lower or set max 0 to block). Unset fields inherit. */
  async setLimitOverride(admin: AdminUser, phone: string, side: Side, override: LimitOverride, reason: string) {
    this.authorize(admin, reason);
    if (!isUgandanMsisdn(phone)) throw new HttpError(422, "Enter a valid Ugandan phone number");
    if (Object.values(override).every((v) => v === undefined)) throw new HttpError(422, "Set at least one limit");
    const problem = invalidLimits(effectiveLimits(await this.deps.limitService.global(side), override));
    if (problem) throw new HttpError(422, `With the global limits: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}`);
    const msisdn = toInternationalMsisdn(phone);
    await this.deps.limits.setOverride(msisdn, maskMsisdn(msisdn), side, override, { reason: reason.trim(), updatedBy: actorOf(admin) });
  }

  async removeLimitOverride(admin: AdminUser, id: string, reason: string) {
    this.authorize(admin, reason);
    if (!(await this.deps.limits.removeOverride(id))) throw new HttpError(404, "That override was already removed");
  }

  private authorize(admin: AdminUser, reason: string) {
    if (!admin.active || admin.role !== "operator") throw new HttpError(403, "Only operators can do this");
    if (reason.trim().length < MIN_REASON) throw new HttpError(422, `Give a reason (at least ${MIN_REASON} characters)`);
  }
}
