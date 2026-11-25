import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeBolt11 } from "../bolt11";
import { GuardedLightningProvider } from "../guarded-lightning-provider";
import { LndClient } from "./lnd-client";
import { LndLightningProvider } from "./lnd-lightning-provider";

// Runs against a Polar regtest network (bun run polar:setup), configured in .env.test.local:
// TEST_LND_* = alice (the desk), TEST_LND_PAYER_* = bob (stands in for the user's wallet).
const configured = !!process.env.TEST_LND_REST_URL && !!process.env.TEST_LND_PAYER_REST_URL;

const client = (prefix: string) =>
  new LndClient({
    restUrl: process.env[`${prefix}_REST_URL`]!,
    macaroonHex: process.env[`${prefix}_MACAROON_HEX`]!,
    tlsCertPem: readFileSync(process.env[`${prefix}_TLS_CERT_PATH`]!, "utf8"),
  });

const sha256 = (hex: string) => createHash("sha256").update(Buffer.from(hex, "hex")).digest("hex");
const ref = () => `MOTC-T${Date.now().toString(36).toUpperCase()}`;

// Polar nodes on a busy laptop can take several seconds per call.
const SLOW = 120_000;

describe.skipIf(!configured)("LndLightningProvider on Polar regtest", () => {
  const desk = () => new LndLightningProvider(client("TEST_LND"));
  const userWallet = () => new LndLightningProvider(client("TEST_LND_PAYER"));

  it(
    "creates a regtest invoice that the user's wallet pays, then reports it PAID with a valid preimage",
    async () => {
      const id = ref();
      const invoice = await desk().createInvoice({ sats: 1_000, memo: `MOTC ${id}`, expiresAt: new Date(Date.now() + 10 * 60_000), externalId: id });

      const decoded = decodeBolt11(invoice.bolt11);
      expect(decoded.network).toBe("bcrt");
      expect(decoded.amountMsat).toBe(BigInt(1_000_000));
      expect(decoded.paymentHash).toBe(invoice.paymentHash);
      expect((await desk().getInvoiceStatus(invoice.paymentHash)).status).toBe("PENDING");

      const paid = await userWallet().payInvoice({ bolt11: invoice.bolt11, maxFeeSats: 10 });
      expect(paid.status).toBe("SUCCEEDED");

      const status = await desk().getInvoiceStatus(invoice.paymentHash);
      expect(status.status).toBe("PAID");
      expect(sha256(status.preimage!)).toBe(invoice.paymentHash);
    },
    SLOW,
  );

  it(
    "pays out to the user's invoice with a fee cap, and a retry reports ALREADY_PAID instead of paying twice",
    async () => {
      const id = ref();
      const userInvoice = await userWallet().createInvoice({ sats: 2_000, memo: id, expiresAt: new Date(Date.now() + 10 * 60_000), externalId: id });

      const first = await desk().payInvoice({ bolt11: userInvoice.bolt11, maxFeeSats: 10 });
      expect(first.status).toBe("SUCCEEDED");
      if (first.status === "SUCCEEDED") expect(sha256(first.preimage!)).toBe(userInvoice.paymentHash);

      const retry = await desk().payInvoice({ bolt11: userInvoice.bolt11, maxFeeSats: 10 });
      expect(retry.status).toBe("ALREADY_PAID");
      expect((await userWallet().getInvoiceStatus(userInvoice.paymentHash)).status).toBe("PAID");
    },
    SLOW,
  );

  it(
    "refuses an over-limit payout in the guard before LND is asked to pay",
    async () => {
      const id = ref();
      const userInvoice = await userWallet().createInvoice({ sats: 5_000, memo: id, expiresAt: new Date(Date.now() + 10 * 60_000), externalId: id });
      const guarded = new GuardedLightningProvider(desk(), { maxPayoutSats: 1_000, feeCapBps: 50, minFeeCapSats: 10 });

      await expect(guarded.payInvoice({ bolt11: userInvoice.bolt11, maxFeeSats: 10 })).resolves.toEqual({
        status: "FAILED",
        reason: "payout 5000 sats exceeds the 1000 sat limit",
      });
      expect((await userWallet().getInvoiceStatus(userInvoice.paymentHash)).status).toBe("PENDING");
    },
    SLOW,
  );

  it("reads the desk's spendable channel balance", async () => {
    expect(await desk().getBalanceSats()).toBeGreaterThan(0);
  }, SLOW);
});
