import type { Side } from "@/core/trade/types";
import { HttpError } from "@/server/lib/http";
import type { OrderService } from "@/server/orders/order-service";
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
    const entry = paused ? { paused, reason: reason.trim(), by: admin.email, at: new Date().toISOString() } : { paused: false };
    await this.deps.settings.setSide(side, entry, actorOf(admin));
  }

  /** Closes a reconciliation finding. Any money fix (refund, retry) is a separate, audited order action. */
  async resolveFinding(admin: AdminUser, id: string, reason: string) {
    this.authorize(admin, reason);
    const resolved = await this.deps.findings.resolve(id, actorOf(admin), reason.trim(), new Date());
    if (!resolved) throw new HttpError(404, "That finding is already resolved");
  }

  private authorize(admin: AdminUser, reason: string) {
    if (!admin.active || admin.role !== "operator") throw new HttpError(403, "Only operators can do this");
    if (reason.trim().length < MIN_REASON) throw new HttpError(422, `Give a reason (at least ${MIN_REASON} characters)`);
  }
}
