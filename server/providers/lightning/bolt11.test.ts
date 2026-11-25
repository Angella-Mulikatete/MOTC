import { describe, expect, it } from "vitest";
import { decodeBolt11 } from "./bolt11";

// Public sample invoice from the light-bolt11-decoder README (20u = 2,000 sats, mainnet).
const SAMPLE =
  "lnbc20u1p3y0x3hpp5743k2g0fsqqxj7n8qzuhns5gmkk4djeejk3wkp64ppevgekvc0jsdqcve5kzar2v9nr5gpqd4hkuetesp5ez2g297jduwc20t6lmqlsg3man0vf2jfd8ar9fh8fhn2g8yttfkqxqy9gcqcqzys9qrsgqrzjqtx3k77yrrav9hye7zar2rtqlfkytl094dsp0ms5majzth6gt7ca6uhdkxl983uywgqqqqlgqqqvx5qqjqrzjqd98kxkpyw0l9tyy8r8q57k7zpy9zjmh6sez752wj6gcumqnj3yxzhdsmg6qq56utgqqqqqqqqqqqeqqjq7jd56882gtxhrjm03c93aacyfy306m4fq0tskf83c0nmet8zc2lxyyg3saz8x6vwcp26xnrlagf9semau3qm2glysp7sv95693fphvsp54l567";

describe("decodeBolt11", () => {
  it("reads amount, hash, network and expiry", () => {
    const d = decodeBolt11(SAMPLE);
    expect(d.amountMsat).toBe(BigInt(2_000_000));
    expect(d.paymentHash).toMatch(/^[0-9a-f]{64}$/);
    expect(d.network).toBe("bc");
    expect(d.expiresAt.getTime()).toBeGreaterThan(Date.UTC(2022, 0, 1));
  });

  it("accepts the lightning: prefix and upper case (QR codes)", () => {
    expect(decodeBolt11(`LIGHTNING:${SAMPLE.toUpperCase()}`).paymentHash).toBe(decodeBolt11(SAMPLE).paymentHash);
  });

  it("throws on garbage", () => {
    expect(() => decodeBolt11("lnbc1notaninvoice")).toThrow();
  });
});
