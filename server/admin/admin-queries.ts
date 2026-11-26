import { isTerminal, ORDER_STATUSES } from "@/core/orders";
import { getRepositories } from "@/server/db/repositories";
import { maskMsisdn } from "@/server/orders/to-public-order";
import type { AdminUser } from "./admin-user-repository";

export const ORDER_VIEWS = ["review", "stuck", "all"] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

/** An order that hasn't changed for this long while still in progress is "stuck". */
export const STUCK_AFTER_MS = 15 * 60_000;

const inProgress = ORDER_STATUSES.filter((s) => !isTerminal(s) && s !== "NEEDS_REVIEW");

/** Read side of the ops console. */
export const adminQueries = {
  listOrders(view: OrderView, search?: string) {
    const { orders } = getRepositories();
    if (view === "review") return orders.list({ statuses: ["NEEDS_REVIEW"], search });
    if (view === "stuck") return orders.list({ statuses: inProgress, updatedBefore: new Date(Date.now() - STUCK_AFTER_MS), search });
    return orders.list({ search });
  },

  async orderDetail(ref: string, viewer: AdminUser) {
    const repos = getRepositories();
    const order = await repos.orders.findByRef(ref);
    if (!order) return undefined;
    const [collection, payout, lnPayment, events, findings] = await Promise.all([
      repos.payments.findMomoFor(ref, "collect"),
      repos.payments.findMomoFor(ref, "payout"),
      repos.payments.findLnPayment(ref),
      repos.events.listForOrder(ref),
      repos.findings.listForOrder(ref),
    ]);
    // Operators see the full number (needed for manual refunds); viewers only the masked one.
    const phone = viewer.role === "operator" ? `+${order.msisdn}` : maskMsisdn(order.msisdn);
    return { order: { ...order, msisdn: undefined }, phone, collection, payout, lnPayment, events, findings };
  },

  trading: () => getRepositories().settings.getTrading(),

  /** Float balances as of the worker's last treasury check (undefined until it has run). */
  treasury: () => getRepositories().settings.getTreasury(),

  /** Open reconciliation findings, and the most recently resolved ones. */
  async findings() {
    const { findings } = getRepositories();
    const [open, resolved] = await Promise.all([findings.list({ open: true, limit: 200 }), findings.list({ open: false, limit: 20 })]);
    return { open, resolved };
  },
};

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof adminQueries.orderDetail>>>;
