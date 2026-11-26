import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, effectiveLimits, invalidLimits, orderProblem, tradeSizeProblem } from "./limits";

const base = DEFAULT_LIMITS.buy;

describe("limits", () => {
  it("checks trade size against min and max, and treats max 0 as blocked", () => {
    expect(tradeSizeProblem(base, 4_999)).toBe("The minimum trade is 5,000 UGX.");
    expect(tradeSizeProblem(base, 5_000)).toBeUndefined();
    expect(tradeSizeProblem(base, 2_000_001)).toBe("The maximum per trade is 2,000,000 UGX.");
    expect(tradeSizeProblem({ ...base, minUgx: 0, maxUgx: 0 }, 10_000)).toMatch(/can't trade/);
  });

  it("counts this trade against the daily and 30-day totals", () => {
    expect(orderProblem(base, 1_000_000, { dayUgx: 4_000_000, monthUgx: 4_000_000 })).toBeUndefined();
    expect(orderProblem(base, 1_000_001, { dayUgx: 4_000_000, monthUgx: 4_000_000 })).toBe(
      "This trade would pass your daily limit of 5,000,000 UGX (1,000,000 UGX left today).",
    );
    expect(orderProblem(base, 500_000, { dayUgx: 0, monthUgx: 19_800_000 })).toBe("This trade would pass your 30-day limit of 20,000,000 UGX (200,000 UGX left).");
  });

  it("applies only the fields an override sets", () => {
    expect(effectiveLimits(base, { maxUgx: 5_000_000, dailyMaxUgx: undefined })).toEqual({ ...base, maxUgx: 5_000_000 });
  });

  it("rejects inconsistent limits", () => {
    expect(invalidLimits(base)).toBeUndefined();
    expect(invalidLimits({ ...base, minUgx: 3_000_000 })).toMatch(/Minimum/);
    expect(invalidLimits({ ...base, dailyMaxUgx: 30_000_000 })).toMatch(/Daily/);
    expect(invalidLimits({ ...base, maxUgx: 1.5 })).toMatch(/whole/);
  });
});
