import { describe, expect, it } from "vitest";
import { isLightningAddress, isUgandanMsisdn } from "./validation";

describe("isUgandanMsisdn", () => {
  it.each(["0772 123 456", "+256772123456", "256701234567"])("accepts %s", (n) => {
    expect(isUgandanMsisdn(n)).toBe(true);
  });
  it.each(["0612345678", "077212345", "+254712345678", ""])("rejects %s", (n) => {
    expect(isUgandanMsisdn(n)).toBe(false);
  });
});

describe("isLightningAddress", () => {
  it.each(["you@wallet.com", "sat.stacker@getalby.com"])("accepts %s", (a) => {
    expect(isLightningAddress(a)).toBe(true);
  });
  it.each(["bc1qxyz", "you@", "@wallet.com", "you@wallet"])("rejects %s", (a) => {
    expect(isLightningAddress(a)).toBe(false);
  });
});
