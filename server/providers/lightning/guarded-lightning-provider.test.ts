import { describe, expect, it, vi } from "vitest";
import { feeCapFor, GuardedLightningProvider, type PayoutLimits } from "./guarded-lightning-provider";
import type { LightningProvider } from "./lightning-provider";

const decoded = vi.hoisted(() => ({ amountMsat: undefined as bigint | undefined }));
vi.mock("./bolt11", () => ({ decodeBolt11: () => ({ amountMsat: decoded.amountMsat }) }));

const limits: PayoutLimits = { maxPayoutSats: 100_000, feeCapBps: 50, minFeeCapSats: 10 };

const inner = () => {
  const payInvoice = vi.fn(async () => ({ status: "SUCCEEDED" as const, feeSats: 1 }));
  return { provider: { name: "x", payInvoice } as unknown as LightningProvider, payInvoice };
};

describe("feeCapFor", () => {
  it("is 0.5% with a 10 sat floor", () => {
    expect(feeCapFor(1_000, limits)).toBe(10);
    expect(feeCapFor(60_606, limits)).toBe(304);
  });
});

describe("GuardedLightningProvider", () => {
  it("passes payouts within the limit through with the tighter fee cap", async () => {
    decoded.amountMsat = BigInt(60_606_000);
    const { provider, payInvoice } = inner();
    await new GuardedLightningProvider(provider, limits).payInvoice({ bolt11: "lnbc1", maxFeeSats: 5_000 });
    expect(payInvoice).toHaveBeenCalledWith({ bolt11: "lnbc1", maxFeeSats: 304 });
  });

  it("refuses payouts above the limit without calling the provider", async () => {
    decoded.amountMsat = BigInt(100_001_000);
    const { provider, payInvoice } = inner();
    await expect(new GuardedLightningProvider(provider, limits).payInvoice({ bolt11: "lnbc1", maxFeeSats: 10 })).resolves.toEqual({
      status: "FAILED",
      reason: "payout 100001 sats exceeds the 100000 sat limit",
    });
    expect(payInvoice).not.toHaveBeenCalled();
  });

  it("refuses amountless invoices", async () => {
    decoded.amountMsat = undefined;
    const { provider, payInvoice } = inner();
    await expect(new GuardedLightningProvider(provider, limits).payInvoice({ bolt11: "lnbc1", maxFeeSats: 10 })).resolves.toMatchObject({
      status: "FAILED",
    });
    expect(payInvoice).not.toHaveBeenCalled();
  });
});
