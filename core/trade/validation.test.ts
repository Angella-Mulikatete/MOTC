import { describe, expect, it } from "vitest";
import { isLightningAddress, isLocalLightningAddress, isUgandanMsisdn } from "./validation";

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

describe("isLocalLightningAddress", () => {
  it.each(["bob@localhost:4040", "bob@127.0.0.1:4040", "bob@localhost"])("accepts %s", (a) => {
    expect(isLocalLightningAddress(a)).toBe(true);
  });
  it.each(["you@wallet.com", "bob@localhost.evil.com", "bob@10.0.0.1:4040", "@localhost:4040"])("rejects %s", (a) => {
    expect(isLocalLightningAddress(a)).toBe(false);
  });
});
