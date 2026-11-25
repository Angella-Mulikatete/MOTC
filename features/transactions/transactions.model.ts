import type { Side } from "@/core/trade/types";
import type { PublicOrder } from "@/features/orders/order.contract";
import type { SavedOrder } from "@/features/orders/order-history";

export type SideFilter = "all" | Side;

/** A saved reference plus its server details (missing if the desk no longer has it). */
export interface TransactionRow {
  saved: SavedOrder;
  order?: PublicOrder;
}

export interface TransactionStats {
  count: number;
  boughtSats: number;
  soldSats: number;
}

export function joinRows(saved: SavedOrder[], orders: PublicOrder[] = []): TransactionRow[] {
  const byRef = new Map(orders.map((o) => [o.ref, o]));
  return saved.map((s) => ({ saved: s, order: byRef.get(s.ref) }));
}

export const filterRows = (rows: TransactionRow[], filter: SideFilter) =>
  filter === "all" ? rows : rows.filter((r) => r.saved.side === filter);

/** Only completed orders count towards bought/sold totals. */
export function computeStats(rows: TransactionRow[]): TransactionStats {
  return rows.reduce<TransactionStats>(
    (stats, { order }) => {
      if (order?.stage !== "completed") return stats;
      if (order.side === "buy") stats.boughtSats += order.quote.youReceive.value;
      else stats.soldSats += order.quote.youPay.value;
      return stats;
    },
    { count: rows.length, boughtSats: 0, soldSats: 0 },
  );
}
