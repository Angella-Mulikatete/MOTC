import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MsisdnCipher } from "./msisdn-cipher";

const key = randomBytes(32).toString("base64");

describe("MsisdnCipher", () => {
  const cipher = new MsisdnCipher(key);

  it("round-trips and never stores the plain number", () => {
    const enc = cipher.encrypt("256772123456");
    expect(enc).not.toContain("256772123456");
    expect(cipher.decrypt(enc)).toBe("256772123456");
  });

  it("uses a fresh IV per encryption but a stable hash", () => {
    expect(cipher.encrypt("256772123456")).not.toBe(cipher.encrypt("256772123456"));
    expect(cipher.hash("256772123456")).toBe(cipher.hash("256772123456"));
    expect(cipher.hash("256772123456")).not.toBe(cipher.hash("256772123457"));
  });

  it("rejects tampered ciphertext and wrong keys", () => {
    const enc = cipher.encrypt("256772123456");
    const tampered = enc.slice(0, -4) + (enc.endsWith("AAAA") ? "BBBB" : "AAAA");
    expect(() => cipher.decrypt(tampered)).toThrow();
    expect(() => new MsisdnCipher(randomBytes(32).toString("base64")).decrypt(enc)).toThrow();
  });

  it("refuses keys of the wrong size", () => {
    expect(() => new MsisdnCipher(randomBytes(16).toString("base64"))).toThrow();
  });
});
