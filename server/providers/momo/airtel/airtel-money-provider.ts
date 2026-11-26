import { providerFetch } from "../../provider-error";
import type { MobileMoneyProvider, MomoRequest, MomoStatus, MomoStatusResult } from "../mobile-money-provider";
import { parseBalance } from "../parse-balance";
import { TokenCache } from "../token-cache";

export interface AirtelConfig {
  /** https://openapiuat.airtel.africa (UAT) or https://openapi.airtel.africa (live). */
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  /** Disbursement PIN, already RSA-encrypted with Airtel's public key (from the developer portal). */
  encryptedPin: string;
  country?: string;
  currency?: string;
}

/** Airtel transaction status codes: TS success, TF failed, TIP in progress, TA ambiguous. */
const statusMap: Record<string, MomoStatus> = { TS: "SUCCESSFUL", TF: "FAILED", TIP: "PENDING", TA: "PENDING" };

/** Airtel wants the national number without the country code. */
const nationalMsisdn = (msisdn: string) => msisdn.replace(/^\+?256/, "");

/**
 * Airtel Africa Open API: USSD-push collection (merchant/v1/payments) and
 * disbursement (standard/v1/disbursements). Our reference is the transaction id,
 * so a retry reuses the same id.
 */
export class AirtelMoneyProvider implements MobileMoneyProvider {
  readonly network = "airtel" as const;
  private readonly tokens = new TokenCache(() => this.fetchToken());
  private readonly country: string;
  private readonly currency: string;

  constructor(private readonly config: AirtelConfig) {
    this.country = config.country ?? "UG";
    this.currency = config.currency ?? "UGX";
  }

  async requestToPay({ msisdn, amountUgx, reference }: MomoRequest) {
    const id = `${reference}-C`;
    await this.post("/merchant/v1/payments/", {
      reference: `MOTC ${reference}`,
      subscriber: { country: this.country, currency: this.currency, msisdn: nationalMsisdn(msisdn) },
      transaction: { amount: amountUgx, country: this.country, currency: this.currency, id },
    });
    return { providerRef: id };
  }

  getCollectionStatus(providerRef: string) {
    return this.status(`/standard/v1/payments/${providerRef}`);
  }

  async transfer({ msisdn, amountUgx, reference }: MomoRequest) {
    const id = `${reference}-D`;
    await this.post("/standard/v1/disbursements/", {
      payee: { msisdn: nationalMsisdn(msisdn) },
      reference: `MOTC ${reference}`,
      pin: this.config.encryptedPin,
      transaction: { amount: amountUgx, id },
    });
    return { providerRef: id };
  }

  getTransferStatus(providerRef: string) {
    return this.status(`/standard/v1/disbursements/${providerRef}`);
  }

  async getPayoutBalanceUgx() {
    const res = await providerFetch("airtel", `${this.config.baseUrl}/standard/v1/users/balance`, { headers: await this.headers() });
    const body = (await res.json()) as { data?: { balance?: string | number } };
    return parseBalance("airtel", body.data?.balance);
  }

  private async status(path: string): Promise<MomoStatusResult> {
    const res = await providerFetch("airtel", `${this.config.baseUrl}${path}`, { headers: await this.headers() });
    const body = (await res.json()) as { data?: { transaction?: { status?: string; airtel_money_id?: string; message?: string } } };
    const tx = body.data?.transaction;
    return { status: statusMap[tx?.status ?? ""] ?? "PENDING", providerTxId: tx?.airtel_money_id, reason: tx?.message };
  }

  private async post(path: string, body: unknown) {
    await providerFetch("airtel", `${this.config.baseUrl}${path}`, {
      method: "POST",
      headers: await this.headers(),
      body: JSON.stringify(body),
    });
  }

  private async headers() {
    return {
      Authorization: `Bearer ${await this.tokens.get()}`,
      "X-Country": this.country,
      "X-Currency": this.currency,
      "Content-Type": "application/json",
      Accept: "*/*",
    };
  }

  private async fetchToken() {
    const res = await providerFetch("airtel", `${this.config.baseUrl}/auth/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "*/*" },
      body: JSON.stringify({ client_id: this.config.clientId, client_secret: this.config.clientSecret, grant_type: "client_credentials" }),
    });
    const body = (await res.json()) as { access_token: string; expires_in: number | string };
    return { token: body.access_token, expiresInSec: Number(body.expires_in) };
  }
}
