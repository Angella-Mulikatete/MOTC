import { afterEach, describe, expect, it, vi } from "vitest";
import { stubFetch } from "../fetch-stub";
import { AirtelMoneyProvider, type AirtelConfig } from "./airtel-money-provider";

const BASE = "https://openapiuat.airtel.africa";
const config: AirtelConfig = { baseUrl: BASE, clientId: "id", clientSecret: "secret", encryptedPin: "ENC_PIN" };

const tokenRoute = (method: string, url: string): [number, unknown] | undefined =>
  url.endsWith("/auth/oauth2/token") ? [200, { access_token: "tok", expires_in: "180", token_type: "bearer" }] : undefined;

afterEach(() => vi.unstubAllGlobals());

describe("AirtelMoneyProvider", () => {
  it("authenticates with client credentials and sends a USSD-push collection", async () => {
    const requests = stubFetch((m, u) => tokenRoute(m, u) ?? [200, { data: { transaction: { id: "MOTC-ABC234-C", status: "Success." } } }]);
    const { providerRef } = await new AirtelMoneyProvider(config).requestToPay({ msisdn: "256701234567", amountUgx: 207000, reference: "MOTC-ABC234" });

    expect(providerRef).toBe("MOTC-ABC234-C");
    const [token, pay] = requests;
    expect(token.body).toEqual({ client_id: "id", client_secret: "secret", grant_type: "client_credentials" });
    expect(pay.url).toBe(`${BASE}/merchant/v1/payments/`);
    expect(pay.headers).toMatchObject({ Authorization: "Bearer tok", "X-Country": "UG", "X-Currency": "UGX" });
    expect(pay.body).toEqual({
      reference: "MOTC MOTC-ABC234",
      subscriber: { country: "UG", currency: "UGX", msisdn: "701234567" },
      transaction: { amount: 207000, country: "UG", currency: "UGX", id: "MOTC-ABC234-C" },
    });
  });

  it("sends disbursements with the encrypted PIN and national msisdn", async () => {
    const requests = stubFetch((m, u) => tokenRoute(m, u) ?? [200, { data: { transaction: { id: "MOTC-SELL22-D" } } }]);
    const { providerRef } = await new AirtelMoneyProvider(config).transfer({ msisdn: "256701234567", amountUgx: 191000, reference: "MOTC-SELL22" });
    expect(providerRef).toBe("MOTC-SELL22-D");
    expect(requests.at(-1)).toMatchObject({
      url: `${BASE}/standard/v1/disbursements/`,
      body: { payee: { msisdn: "701234567" }, reference: "MOTC MOTC-SELL22", pin: "ENC_PIN", transaction: { amount: 191000, id: "MOTC-SELL22-D" } },
    });
  });

  it.each([
    ["TS", "SUCCESSFUL"],
    ["TF", "FAILED"],
    ["TIP", "PENDING"],
    ["TA", "PENDING"],
  ])("maps transaction status %s → %s", async (code, status) => {
    stubFetch((m, u) => tokenRoute(m, u) ?? [200, { data: { transaction: { status: code, airtel_money_id: "AM1", message: "msg" } } }]);
    await expect(new AirtelMoneyProvider(config).getCollectionStatus("MOTC-X-C")).resolves.toEqual({ status, providerTxId: "AM1", reason: "msg" });
  });

  it("queries disbursement status by our transaction id", async () => {
    const requests = stubFetch((m, u) => tokenRoute(m, u) ?? [200, { data: { transaction: { status: "TS" } } }]);
    await new AirtelMoneyProvider(config).getTransferStatus("MOTC-SELL22-D");
    expect(requests.at(-1)!.url).toBe(`${BASE}/standard/v1/disbursements/MOTC-SELL22-D`);
  });

  it("reads the disbursement wallet balance", async () => {
    const requests = stubFetch((m, u) => tokenRoute(m, u) ?? [200, { data: { balance: "3400000", currency: "UGX", account_status: "ACTIVE" } }]);
    await expect(new AirtelMoneyProvider(config).getPayoutBalanceUgx()).resolves.toBe(3_400_000);
    expect(requests.at(-1)!.url).toBe(`${BASE}/standard/v1/users/balance`);
  });
});
