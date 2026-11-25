import type { Side } from "@/core/trade/types";

const KEY = "motc-orders";
const MAX = 50;

export interface SavedOrder {
  ref: string;
  side: Side;
  createdAt: string;
}

/** Repository for order references kept on this device (no accounts in v1). */
export const orderHistory = {
  list(): SavedOrder[] {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "[]") as SavedOrder[];
    } catch {
      return [];
    }
  },

  add(order: SavedOrder) {
    try {
      const rest = this.list().filter((o) => o.ref !== order.ref);
      localStorage.setItem(KEY, JSON.stringify([order, ...rest].slice(0, MAX)));
    } catch {
      // Storage unavailable: the order still exists server-side under its reference.
    }
  },
};
