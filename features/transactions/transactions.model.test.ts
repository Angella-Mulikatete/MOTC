import { describe, expect, it } from "vitest";
import type { PublicOrder } from "@/features/orders/order.contract";
import { computeStats, filterRows, joinRows } from "./transactions.model";

const saved = (ref: string, side: "buy" | "sell") => ({ ref, side, createdAt: "2026-11-25T10:00:00Z" });

const order = (ref: string, side: "buy" | "sell", stage: PublicOrder["stage"], sats: number) =>
  ({
    ref,
    side,
    stage,
    quote: {
      youPay: side === "buy" ? { currency: "UGX", value: 1 } : { currency: "SATS", value: sats },
      youReceive: side === "buy" ? { currency: "SATS", value: sats } : { currency: "UGX", value: 1 },
    },
  }) as unknown as PublicOrder;

const rows = joinRows(
  [saved("MOTC-AAAAAA", "buy"), saved("MOTC-BBBBBB", "sell"), saved("MOTC-CCCCCC", "buy"), saved("MOTC-DDDDDD", "buy")],
  [
    order("MOTC-AAAAAA", "buy", "completed", 1000),
    order("MOTC-BBBBBB", "sell", "completed", 400),
    order("MOTC-CCCCCC", "buy", "pending", 9999),
  ],
);

describe("transactions model", () => {
  it("keeps saved order even when the server has no details", () => {
    expect(rows.map((r) => !!r.order)).toEqual([true, true, true, false]);
  });

  it("totals only completed orders", () => {
    expect(computeStats(rows)).toEqual({ count: 4, boughtSats: 1000, soldSats: 400 });
  });

  it("filters by side", () => {
    expect(filterRows(rows, "sell").map((r) => r.saved.ref)).toEqual(["MOTC-BBBBBB"]);
    expect(filterRows(rows, "all")).toHaveLength(4);
  });
});
