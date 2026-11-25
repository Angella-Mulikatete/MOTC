import { randomHex } from "@/server/lib/random";
import type { LightningProvider } from "./lightning-provider";

const BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

const fakeBolt11 = (sats: number) =>
  `lnbc${sats * 10}n1p` +
  Array.from(crypto.getRandomValues(new Uint8Array(200)), (b) => BECH32[b % 32]).join("");

/** Returns realistic-looking but unpayable data. Dev and tests only. */
export class MockLightningProvider implements LightningProvider {
  async createInvoice({ sats, expiresAt }: { sats: number; expiresAt: Date }) {
    return { bolt11: fakeBolt11(sats), paymentHash: randomHex(32), expiresAt: expiresAt.toISOString() };
  }

  async payLightningAddress() {
    return { preimage: randomHex(32) };
  }
}
