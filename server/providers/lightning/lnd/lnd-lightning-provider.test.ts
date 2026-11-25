import { describe, expect, it, vi } from "vitest";
import type { LndClient } from "./lnd-client";
import { LndLightningProvider } from "./lnd-lightning-provider";

const b64 = (hex: string) => Buffer.from(hex, "hex").toString("base64");

function fakeLnd(handler: (method: string, path: string, body?: unknown) => unknown) {
  const calls: [string, string, unknown?][] = [];
  const lnd = {
    call: vi.fn(async (method: string, path: string, body?: unknown) => {
      calls.push([method, path, body]);
      return handler(method, path, body);
    }),
  } as unknown as LndClient;
  return { lnd, calls };
}

describe("LndLightningProvider", () => {
  it("creates an invoice and converts the base64 hash to hex", async () => {
    const { lnd, calls } = fakeLnd(() => ({ r_hash: b64("ab".repeat(32)), payment_request: "lnbcrt1x" }));
    const inv = await new LndLightningProvider(lnd).createInvoice({ sats: 1000, memo: "MOTC-A", expiresAt: new Date(Date.now() + 600_000), externalId: "MOTC-A" });
    expect(inv).toMatchObject({ bolt11: "lnbcrt1x", paymentHash: "ab".repeat(32) });
    expect(calls[0]).toEqual(["POST", "/v1/invoices", { value: "1000", memo: "MOTC-A", expiry: expect.stringMatching(/^(599|600)$/) }]);
  });

  it.each([
    ["OPEN", "PENDING"],
    ["SETTLED", "PAID"],
    ["CANCELED", "EXPIRED"],
  ])("maps invoice state %s → %s", async (state, status) => {
    const { lnd } = fakeLnd(() => ({ state, r_preimage: b64("cd".repeat(32)) }));
    const res = await new LndLightningProvider(lnd).getInvoiceStatus("ab");
    expect(res.status).toBe(status);
    expect(res.preimage).toBe(status === "PAID" ? "cd".repeat(32) : undefined);
  });

  it("pays with LND's fixed fee limit", async () => {
    const { lnd, calls } = fakeLnd(() => ({ payment_preimage: b64("ef".repeat(32)), payment_route: { total_fees: "2" } }));
    await expect(new LndLightningProvider(lnd).payInvoice({ bolt11: "lnbcrt1y", maxFeeSats: 25 })).resolves.toEqual({
      status: "SUCCEEDED",
      preimage: "ef".repeat(32),
      feeSats: 2,
    });
    expect(calls[0][2]).toEqual({ payment_request: "lnbcrt1y", fee_limit: { fixed: "25" } });
  });

  it.each([
    ["invoice is already paid", { status: "ALREADY_PAID" }],
    ["unable to find a path to destination", { status: "FAILED", reason: "unable to find a path to destination" }],
  ])("maps payment error %j", async (payment_error, expected) => {
    const { lnd } = fakeLnd(() => ({ payment_error }));
    await expect(new LndLightningProvider(lnd).payInvoice({ bolt11: "x", maxFeeSats: 1 })).resolves.toEqual(expected);
  });
});
