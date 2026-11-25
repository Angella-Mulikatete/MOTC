import { describe, expect, it } from "vitest";
import { verifySvixSignature } from "./svix-signature";

// Worked example from Svix's webhook verification docs.
const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const ID = "msg_p5jXN8AQM9LWM0D4loKWxJek";
const TS = 1614265330;
const BODY = '{"test": 2432232314}';
const SIGNATURE = "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=";

const headers = (signature: string, timestamp = String(TS)) => ({ id: ID, timestamp, signature });

describe("verifySvixSignature", () => {
  it("accepts Svix's documented example", () => {
    expect(verifySvixSignature(SECRET, headers(SIGNATURE), BODY, TS)).toBe(true);
  });

  it("accepts the match among several signatures (key rotation)", () => {
    expect(verifySvixSignature(SECRET, headers(`v1,AAAA ${SIGNATURE}`), BODY, TS)).toBe(true);
  });

  it("rejects a changed body, a wrong secret, an old timestamp and missing headers", () => {
    expect(verifySvixSignature(SECRET, headers(SIGNATURE), BODY.replace("2", "3"), TS)).toBe(false);
    expect(verifySvixSignature("whsec_" + Buffer.from("other").toString("base64"), headers(SIGNATURE), BODY, TS)).toBe(false);
    expect(verifySvixSignature(SECRET, headers(SIGNATURE), BODY, TS + 600)).toBe(false);
    expect(verifySvixSignature(SECRET, { id: null, timestamp: String(TS), signature: SIGNATURE }, BODY, TS)).toBe(false);
  });
});
