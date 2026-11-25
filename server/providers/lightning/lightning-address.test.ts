import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LightningAddressResolver } from "./lightning-address";

const decoded = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("./bolt11", () => ({ decodeBolt11: () => decoded.value }));

const METADATA = JSON.stringify([["text/plain", "Pay you@wallet.com"]]);
const metadataHash = createHash("sha256").update(METADATA).digest("hex");

const payRequest = {
  tag: "payRequest",
  callback: "https://wallet.com/lnurlp/you/callback?k=1",
  minSendable: 1_000,
  maxSendable: 100_000_000,
  metadata: METADATA,
};

let calls: string[];
function serve(responses: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      const key = Object.keys(responses).find((k) => url.startsWith(k));
      return new Response(JSON.stringify(key ? responses[key] : { status: "ERROR", reason: "not found" }), { status: 200 });
    }),
  );
}

beforeEach(() => {
  calls = [];
  decoded.value = { amountMsat: BigInt(60_606_000), descriptionHash: metadataHash, network: "bc", paymentHash: "ab" };
  serve({
    "https://wallet.com/.well-known/lnurlp/you": payRequest,
    "https://wallet.com/lnurlp/you/callback": { pr: "lnbc606060n1pinvoice", routes: [] },
  });
});
afterEach(() => vi.unstubAllGlobals());

const resolver = new LightningAddressResolver("bc");

describe("LightningAddressResolver", () => {
  it("fetches and verifies an invoice for the exact amount", async () => {
    await expect(resolver.invoiceFor("You@Wallet.com", 60_606)).resolves.toBe("lnbc606060n1pinvoice");
    expect(calls).toEqual([
      "https://wallet.com/.well-known/lnurlp/you",
      "https://wallet.com/lnurlp/you/callback?k=1&amount=60606000",
    ]);
  });

  it("refuses amounts outside the wallet's limits", async () => {
    await expect(resolver.invoiceFor("you@wallet.com", 200_000)).rejects.toThrow(/accepts 1–100000 sats/);
  });

  it.each([
    ["a different amount", { amountMsat: BigInt(1) }, /invoice amount/],
    ["a mismatched description hash", { descriptionHash: "00" }, /description hash/],
    ["another network", { network: "tb" }, /network "tb"/],
  ])("refuses an invoice with %s", async (_, override, error) => {
    decoded.value = { ...decoded.value, ...override };
    await expect(resolver.invoiceFor("you@wallet.com", 60_606)).rejects.toThrow(error);
  });

  it("surfaces LNURL errors as non-retryable", async () => {
    serve({ "https://wallet.com/.well-known/lnurlp/you": { status: "ERROR", reason: "User not found" } });
    await expect(resolver.invoiceFor("you@wallet.com", 1)).rejects.toMatchObject({ retryable: false, message: expect.stringContaining("User not found") });
  });

  it("rejects malformed addresses without any request", async () => {
    await expect(resolver.invoiceFor("not-an-address", 1)).rejects.toThrow(/invalid Lightning address/);
    expect(calls).toEqual([]);
  });
});
