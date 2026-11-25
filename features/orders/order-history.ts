import type { Side } from "@/core/trade/types";
import { preferencesStore } from "@/features/preferences/preferences.store";
import { createPersistentStore } from "@/lib/persistent-store";

const MAX = 50;

export interface SavedOrder {
  ref: string;
  side: Side;
  createdAt: string;
}

/** Order references kept on this device (no accounts in v1); newest first. */
export const orderHistoryStore = createPersistentStore<SavedOrder[]>("motc-orders", []);

export const orderHistory = {
  /** Respects the "Save transaction history" preference. */
  add(order: SavedOrder) {
    if (!preferencesStore.get().saveHistory) return;
    orderHistoryStore.set((list) => [order, ...list.filter((o) => o.ref !== order.ref)].slice(0, MAX));
  },
  clear() {
    orderHistoryStore.set([]);
  },
};
