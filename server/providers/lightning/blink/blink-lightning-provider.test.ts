import { describe, expect, it, vi } from "vitest";
import type { BlinkClient } from "./blink-client";
import { generateOrderRef, orderRefFrom } from "@/core/orders/ref";
import { BlinkLightningProvider, toBlinkExternalId } from "./blink-lightning-provider";

/** Fake client answering by operation name. */
function fakeClient(responses: Record<string, unknown>) {
  const calls: { op: string; variables: Record<string, unknown> }[] = [];
  const client = {
    walletId: "btc-wallet",
    request: vi.fn(async (query: string, variables: Record<string, unknown> = {}) => {
      const op = /(?:mutation|query)\s+(\w+)/.exec(query)![1];
      calls.push({ op, variables });
      if (!(op in responses)) throw new Error(`unexpected ${op}`);
      return responses[op];
    }),
  } as unknown as BlinkClient;
  return { client, calls };
}

describe("BlinkLightningProvider", () => {
  it("creates an invoice on the BTC wallet, tagged with the order ref", async () => {
    const { client, calls } = fakeClient({
      InvoiceCreate: { lnInvoiceCreate: { errors: [], invoice: { paymentRequest: "lnbc1x", paymentHash: "hash", satoshis: 60606 } } },
    });
    const expiresAt = new Date(Date.now() + 15 * 60_000 + 5_000);
    const invoice = await new BlinkLightningProvider(client).createInvoice({ sats: 60606, memo: "MOTC-ABC234", expiresAt, externalId: "MOTC-ABC234" });

    expect(invoice).toMatchObject({ bolt11: "lnbc1x", paymentHash: "hash" });
    expect(calls[0].variables).toEqual({
      input: { walletId: "btc-wallet", amount: 60606, memo: "MOTC-ABC234", expiresIn: 15, externalId: "motc-abc234" },
    });
  });

  it("sends order refs in the only form Blink accepts as an externalId", () => {
    // Blink's own rule (core/api/src/domain/ledger/validation.ts): lowercase only.
    const blinkRule = /^[a-z0-9_-]{1,100}$/;
    for (let i = 0; i < 50; i++) {
      const ref = generateOrderRef();
      expect(ref).not.toMatch(blinkRule);
      expect(toBlinkExternalId(ref)).toMatch(blinkRule);
      expect(orderRefFrom(toBlinkExternalId(ref))).toBe(ref); // and reads back as the same order
    }
  });

  it("raises payload errors from invoice creation as non-retryable", async () => {
    const { client } = fakeClient({ InvoiceCreate: { lnInvoiceCreate: { errors: [{ message: "Invalid amount" }], invoice: null } } });
    await expect(
      new BlinkLightningProvider(client).createInvoice({ sats: 0, memo: "", expiresAt: new Date(), externalId: "x" }),
    ).rejects.toMatchObject({ retryable: false, message: expect.stringContaining("Invalid amount") });
  });

  it("reads invoice status and preimage", async () => {
    const { client } = fakeClient({ InvoiceStatus: { lnInvoicePaymentStatusByHash: { status: "PAID", paymentPreimage: "pre" } } });
    await expect(new BlinkLightningProvider(client).getInvoiceStatus("hash")).resolves.toEqual({ status: "PAID", preimage: "pre" });
  });

  it("pays after a fee probe within the cap and returns the preimage", async () => {
    const { client, calls } = fakeClient({
      FeeProbe: { lnInvoiceFeeProbe: { amount: 3, errors: [] } },
      PaymentSend: { lnInvoicePaymentSend: { status: "SUCCESS", errors: [], transaction: { settlementFee: -3, settlementVia: { preImage: "pre" } } } },
    });
    await expect(new BlinkLightningProvider(client).payInvoice({ bolt11: "lnbc1x", maxFeeSats: 10 })).resolves.toEqual({
      status: "SUCCEEDED",
      preimage: "pre",
      feeSats: 3,
    });
    expect(calls.map((c) => c.op)).toEqual(["FeeProbe", "PaymentSend"]);
  });

  it("refuses to pay when the probed fee is above the cap", async () => {
    const { client, calls } = fakeClient({ FeeProbe: { lnInvoiceFeeProbe: { amount: 50, errors: [] } } });
    await expect(new BlinkLightningProvider(client).payInvoice({ bolt11: "lnbc1x", maxFeeSats: 10 })).resolves.toEqual({
      status: "FAILED",
      reason: "routing fee 50 sats exceeds cap 10",
    });
    expect(calls.map((c) => c.op)).toEqual(["FeeProbe"]);
  });

  it.each([
    ["PENDING", { status: "PENDING" }],
    ["ALREADY_PAID", { status: "ALREADY_PAID" }],
    ["FAILURE", { status: "FAILED", reason: "no route" }],
  ] as const)("maps %s", async (status, expected) => {
    const { client } = fakeClient({
      FeeProbe: { lnInvoiceFeeProbe: { amount: 0, errors: [] } },
      PaymentSend: { lnInvoicePaymentSend: { status, errors: status === "FAILURE" ? [{ message: "no route" }] : [], transaction: null } },
    });
    await expect(new BlinkLightningProvider(client).payInvoice({ bolt11: "lnbc1x", maxFeeSats: 10 })).resolves.toEqual(expected);
  });

  it("reads the BTC wallet balance and refuses a non-BTC wallet id", async () => {
    const wallets = [
      { id: "btc-wallet", walletCurrency: "BTC", balance: 1234 },
      { id: "usd-wallet", walletCurrency: "USD", balance: 99 },
    ];
    const { client } = fakeClient({ Balance: { me: { defaultAccount: { wallets } } } });
    await expect(new BlinkLightningProvider(client).getBalanceSats()).resolves.toBe(1234);

    const usd = fakeClient({ Balance: { me: { defaultAccount: { wallets } } } }).client;
    Object.defineProperty(usd, "walletId", { value: "usd-wallet" });
    await expect(new BlinkLightningProvider(usd).getBalanceSats()).rejects.toThrow(/not a BTC wallet/);
  });
});
