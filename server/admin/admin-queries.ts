import { isTerminal, ORDER_STATUSES } from "@/core/orders";
import { getRepositories } from "@/server/db/repositories";
import { getLightningProvider } from "@/server/providers";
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
    const [collection, payout, lnPayment, events] = await Promise.all([
      repos.payments.findMomoFor(ref, "collect"),
      repos.payments.findMomoFor(ref, "payout"),
      repos.payments.findLnPayment(ref),
      repos.events.listForOrder(ref),
    ]);
    // Operators see the full number (needed for manual refunds); viewers only the masked one.
    const phone = viewer.role === "operator" ? `+${order.msisdn}` : maskMsisdn(order.msisdn);
    return { order: { ...order, msisdn: undefined }, phone, collection, payout, lnPayment, events };
  },

  trading: () => getRepositories().settings.getTrading(),

  /** Lightning float; undefined if the provider can't be reached right now. */
  async lightningBalanceSats() {
    try {
      return await getLightningProvider().getBalanceSats();
    } catch {
      return undefined;
    }
  },
};

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof adminQueries.orderDetail>>>;
