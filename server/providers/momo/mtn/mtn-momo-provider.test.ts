import { afterEach, describe, expect, it, vi } from "vitest";
import { stubFetch } from "../fetch-stub";
import { referenceUuid } from "../reference-id";
import { MtnMomoProvider, type MtnConfig } from "./mtn-momo-provider";

const BASE = "https://sandbox.momodeveloper.mtn.com";
const config: MtnConfig = {
  baseUrl: BASE,
  targetEnvironment: "sandbox",
  currency: "EUR",
  collection: { subscriptionKey: "col-sub", apiUser: "col-user", apiKey: "col-key" },
  disbursement: { subscriptionKey: "dis-sub", apiUser: "dis-user", apiKey: "dis-key" },
};

const tokenRoute = (method: string, url: string): [number, unknown] | undefined =>
  method === "POST" && url.endsWith("/token/") ? [200, { access_token: `tok-${url.includes("collection") ? "col" : "dis"}`, expires_in: 3600 }] : undefined;

afterEach(() => vi.unstubAllGlobals());

describe("MtnMomoProvider", () => {
  it("flags only the sandbox target environment as a sandbox account", () => {
    expect(new MtnMomoProvider(config).sandbox).toBe(true);
    expect(new MtnMomoProvider({ ...config, targetEnvironment: "mtnuganda" }).sandbox).toBe(false);
  });

  it("sends requesttopay with a deterministic reference id and Collection credentials", async () => {
    const requests = stubFetch((m, u) => tokenRoute(m, u) ?? [202, undefined]);
    const { providerRef } = await new MtnMomoProvider(config).requestToPay({ msisdn: "256772123456", amountUgx: 207000, reference: "MOTC-ABC234" });

    expect(providerRef).toBe(referenceUuid("MOTC-ABC234:collection"));
    const [token, pay] = requests;
    expect(token.headers.Authorization).toBe(`Basic ${Buffer.from("col-user:col-key").toString("base64")}`);
    expect(pay.url).toBe(`${BASE}/collection/v1_0/requesttopay`);
    expect(pay.headers).toMatchObject({
      Authorization: "Bearer tok-col",
      "X-Reference-Id": providerRef,
      "X-Target-Environment": "sandbox",
      "Ocp-Apim-Subscription-Key": "col-sub",
    });
    expect(pay.body).toEqual({
      amount: "207000",
      currency: "EUR",
      externalId: "MOTC-ABC234",
      payer: { partyIdType: "MSISDN", partyId: "256772123456" },
      payerMessage: "MOTC MOTC-ABC234",
      payeeNote: "MOTC MOTC-ABC234",
    });
  });

  it("treats 409 on a retried reference as already submitted, and reuses the cached token", async () => {
    const requests = stubFetch((m, u) => tokenRoute(m, u) ?? [409, { code: "RESOURCE_ALREADY_EXIST" }]);
    const mtn = new MtnMomoProvider(config);
    const first = await mtn.requestToPay({ msisdn: "256772123456", amountUgx: 1, reference: "MOTC-RETRY2" });
    const second = await mtn.requestToPay({ msisdn: "256772123456", amountUgx: 1, reference: "MOTC-RETRY2" });
    expect(second).toEqual(first);
    expect(requests.filter((r) => r.url.endsWith("/token/"))).toHaveLength(1);
  });

  it("uses Disbursement credentials and the payee field for transfers", async () => {
    const requests = stubFetch((m, u) => tokenRoute(m, u) ?? [202, undefined]);
    await new MtnMomoProvider(config).transfer({ msisdn: "256772123456", amountUgx: 191000, reference: "MOTC-SELL22" });
    const transfer = requests.at(-1)!;
    expect(transfer.url).toBe(`${BASE}/disbursement/v1_0/transfer`);
    expect(transfer.headers).toMatchObject({ Authorization: "Bearer tok-dis", "Ocp-Apim-Subscription-Key": "dis-sub" });
    expect(transfer.body).toMatchObject({ payee: { partyIdType: "MSISDN", partyId: "256772123456" } });
  });

  it.each([
    [{ status: "SUCCESSFUL", financialTransactionId: "123" }, { status: "SUCCESSFUL", providerTxId: "123", reason: undefined }],
    [{ status: "FAILED", reason: "PAYER_NOT_FOUND" }, { status: "FAILED", providerTxId: undefined, reason: "PAYER_NOT_FOUND" }],
    [{ status: "PENDING" }, { status: "PENDING", providerTxId: undefined, reason: undefined }],
  ])("maps status %j", async (body, expected) => {
    stubFetch((m, u) => tokenRoute(m, u) ?? [200, body]);
    await expect(new MtnMomoProvider(config).getCollectionStatus("ref-1")).resolves.toEqual(expected);
  });

  it("reads the disbursement account balance, and treats an unreadable one as a retryable error", async () => {
    const requests = stubFetch((m, u) => tokenRoute(m, u) ?? [200, { availableBalance: "1250000", currency: "UGX" }]);
    await expect(new MtnMomoProvider(config).getPayoutBalanceUgx()).resolves.toBe(1_250_000);
    expect(requests.at(-1)!.url).toBe(`${BASE}/disbursement/v1_0/account/balance`);
    expect(requests.at(-1)!.headers).toMatchObject({ Authorization: "Bearer tok-dis", "Ocp-Apim-Subscription-Key": "dis-sub" });

    stubFetch((m, u) => tokenRoute(m, u) ?? [200, { currency: "UGX" }]);
    await expect(new MtnMomoProvider(config).getPayoutBalanceUgx()).rejects.toMatchObject({ retryable: true });
  });

  it("marks 5xx as retryable and 4xx as final", async () => {
    stubFetch((m, u) => tokenRoute(m, u) ?? [503, { message: "down" }]);
    await expect(new MtnMomoProvider(config).getTransferStatus("x")).rejects.toMatchObject({ retryable: true, status: 503 });
    stubFetch((m, u) => tokenRoute(m, u) ?? [400, { message: "bad" }]);
    await expect(new MtnMomoProvider(config).getTransferStatus("x")).rejects.toMatchObject({ retryable: false, status: 400 });
  });
});
