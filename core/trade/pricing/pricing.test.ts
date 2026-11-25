import { describe, expect, it } from "vitest";
import { createPricing, previewQuote } from "./index";

const RATE = 330_000_000; // UGX per BTC

describe("buy pricing", () => {
  it("adds a 3.5% fee and floors sats", () => {
    const q = createPricing("buy").price({ valueUgx: 200_000, rateUgxPerBtc: RATE });
    expect(q.feeUgx).toBe(7_000);
    expect(q.youPay).toEqual({ currency: "UGX", value: 207_000 });
    expect(q.youReceive).toEqual({ currency: "SATS", value: 60_606 }); // 60606.06 floored
  });
});

describe("sell pricing", () => {
  it("deducts a 4.5% fee from the UGX payout", () => {
    const q = createPricing("sell").price({ valueUgx: 200_000, rateUgxPerBtc: RATE });
    expect(q.feeUgx).toBe(9_000);
    expect(q.youPay).toEqual({ currency: "SATS", value: 60_606 });
    expect(q.youReceive).toEqual({ currency: "UGX", value: 191_000 });
  });
});

describe("previewQuote", () => {
  it("converts a sats amount to its UGX value first", () => {
    const q = previewQuote({ side: "buy", amount: 100_000, unit: "sats", rateUgxPerBtc: RATE });
    expect(q?.valueUgx).toBe(330_000);
    expect(q?.sats).toBe(100_000);
  });

  it("keeps precision on very large amounts", () => {
    const q = previewQuote({ side: "buy", amount: 9_000_000_000, unit: "ugx", rateUgxPerBtc: RATE });
    expect(q?.sats).toBe(2_727_272_727);
  });

  it.each([0, -5, 1.5, Number.NaN])("returns null for invalid amount %s", (amount) => {
    expect(previewQuote({ side: "sell", amount, unit: "ugx", rateUgxPerBtc: RATE })).toBeNull();
  });

  it("returns null without a rate", () => {
    expect(previewQuote({ side: "buy", amount: 1000, unit: "ugx", rateUgxPerBtc: 0 })).toBeNull();
  });
});
