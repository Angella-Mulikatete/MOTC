import { randomHex } from "@/server/lib/random";
import type { LightningProvider, PaymentResult } from "./lightning-provider";

const BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

const fakeBolt11 = (sats: number) =>
  `lnbc${sats * 10}n1p` + Array.from(crypto.getRandomValues(new Uint8Array(200)), (b) => BECH32[b % 32]).join("");

/** Realistic-looking but unpayable data; the dev payment simulator drives outcomes. */
export class MockLightningProvider implements LightningProvider {
  readonly name = "mock";

  async createInvoice({ sats, expiresAt }: { sats: number; expiresAt: Date }) {
    return { bolt11: fakeBolt11(sats), paymentHash: randomHex(32), expiresAt: expiresAt.toISOString() };
  }

  async getInvoiceStatus() {
    return { status: "PENDING" as const };
  }

  async payInvoice(): Promise<PaymentResult> {
    return { status: "SUCCEEDED", preimage: randomHex(32), feeSats: 0 };
  }

  async getBalanceSats() {
    return 10_000_000;
  }
}
