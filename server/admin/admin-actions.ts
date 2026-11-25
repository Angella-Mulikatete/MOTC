import type { Side } from "@/core/trade/types";
import { HttpError } from "@/server/lib/http";
import type { OrderService } from "@/server/orders/order-service";
import type { PaymentWorkflow } from "@/server/payments/payment-workflow";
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
    const current = await this.deps.settings.getTrading();
    const entry = paused ? { paused, reason: reason.trim(), by: admin.email, at: new Date().toISOString() } : { paused: false };
    await this.deps.settings.setTrading({ ...current, [side]: entry }, actorOf(admin));
  }

  private authorize(admin: AdminUser, reason: string) {
    if (!admin.active || admin.role !== "operator") throw new HttpError(403, "Only operators can do this");
    if (reason.trim().length < MIN_REASON) throw new HttpError(422, `Give a reason (at least ${MIN_REASON} characters)`);
  }
}
