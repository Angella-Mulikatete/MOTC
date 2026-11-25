import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, generateTotpSecret, totpAt, verifyTotp } from "./totp";

// RFC 6238 Appendix B test vectors (SHA-1 seed "12345678901234567890"), last 6 digits.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("TOTP", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
  ])("matches RFC 6238 at t=%i", (t, code) => {
    expect(totpAt(RFC_SECRET, t)).toBe(code);
  });

  it("accepts one step of clock drift, not more", () => {
    const code = totpAt(RFC_SECRET, 1234567890);
    expect(verifyTotp(RFC_SECRET, code, 1234567890 + 30)).toBe(true);
    expect(verifyTotp(RFC_SECRET, code, 1234567890 + 90)).toBe(false);
    expect(verifyTotp(RFC_SECRET, "12345", 1234567890)).toBe(false);
  });

  it("round-trips base32 and generates 160-bit secrets", () => {
    expect(base32Decode(base32Encode(Buffer.from("hello world"))).toString()).toBe("hello world");
    expect(base32Decode(generateTotpSecret())).toHaveLength(20);
  });
});
