import { ProviderError, providerFetch } from "../../provider-error";
import type { MobileMoneyProvider, MomoRequest, MomoStatus, MomoStatusResult } from "../mobile-money-provider";
import { parseBalance } from "../parse-balance";
import { referenceUuid } from "../reference-id";
import { TokenCache } from "../token-cache";

/** Credentials for one MoMo product (Collection or Disbursement each have their own). */
export interface MtnProductCredentials {
  subscriptionKey: string;
  apiUser: string;
  apiKey: string;
}

export interface MtnConfig {
  /** https://sandbox.momodeveloper.mtn.com (sandbox) or https://proxy.momoapi.mtn.com (live). */
  baseUrl: string;
  /** "sandbox" or "mtnuganda". */
  targetEnvironment: string;
  /** Sandbox only accepts EUR; live Uganda is UGX. */
  currency: string;
  collection: MtnProductCredentials;
  disbursement: MtnProductCredentials;
  callbackUrl?: string;
}

type Product = "collection" | "disbursement";

const statusMap: Record<string, MomoStatus> = { PENDING: "PENDING", SUCCESSFUL: "SUCCESSFUL", FAILED: "FAILED" };

/**
 * MTN MoMo Open API: Collection `requesttopay` and Disbursement `transfer`.
 * Request ids are deterministic UUIDs, so a retried request gets 409 instead of a second charge.
 */
export class MtnMomoProvider implements MobileMoneyProvider {
  readonly network = "mtn" as const;
  /** The sandbox disbursement account can't be funded (it reads 0 or below), so its balance is meaningless. */
  readonly sandbox: boolean;
  private readonly tokens: Record<Product, TokenCache>;

  constructor(private readonly config: MtnConfig) {
    this.sandbox = config.targetEnvironment === "sandbox";
    this.tokens = {
      collection: new TokenCache(() => this.fetchToken("collection")),
      disbursement: new TokenCache(() => this.fetchToken("disbursement")),
    };
  }

  requestToPay(input: MomoRequest) {
    return this.submit("collection", "requesttopay", input, "payer");
  }

  getCollectionStatus(providerRef: string) {
    return this.status("collection", "requesttopay", providerRef);
  }

  transfer(input: MomoRequest) {
    return this.submit("disbursement", "transfer", input, "payee");
  }

  getTransferStatus(providerRef: string) {
    return this.status("disbursement", "transfer", providerRef);
  }

  async getPayoutBalanceUgx() {
    const res = await providerFetch("mtn", `${this.config.baseUrl}/disbursement/v1_0/account/balance`, {
      headers: await this.headers("disbursement"),
    });
    const body = (await res.json()) as { availableBalance?: string };
    return parseBalance("mtn", body.availableBalance);
  }

  private async submit(product: Product, resource: string, input: MomoRequest, party: "payer" | "payee") {
    const providerRef = referenceUuid(`${input.reference}:${product}`);
    try {
      await providerFetch("mtn", `${this.config.baseUrl}/${product}/v1_0/${resource}`, {
        method: "POST",
        headers: {
          ...(await this.headers(product)),
          "X-Reference-Id": providerRef,
          ...(this.config.callbackUrl && { "X-Callback-Url": this.config.callbackUrl }),
        },
        body: JSON.stringify({
          amount: String(input.amountUgx),
          currency: this.config.currency,
          externalId: input.reference,
          [party]: { partyIdType: "MSISDN", partyId: input.msisdn },
          payerMessage: `MOTC ${input.reference}`,
          payeeNote: `MOTC ${input.reference}`,
        }),
      });
    } catch (error) {
      // 409: this reference id was already submitted (a retry) — the original request stands.
      if (!(error instanceof ProviderError && error.status === 409)) throw error;
    }
    return { providerRef };
  }

  private async status(product: Product, resource: string, providerRef: string): Promise<MomoStatusResult> {
    const res = await providerFetch("mtn", `${this.config.baseUrl}/${product}/v1_0/${resource}/${providerRef}`, {
      headers: await this.headers(product),
    });
    const body = (await res.json()) as { status: string; financialTransactionId?: string; reason?: string | { message?: string } };
    return {
      status: statusMap[body.status] ?? "PENDING",
      providerTxId: body.financialTransactionId,
      reason: typeof body.reason === "string" ? body.reason : body.reason?.message,
    };
  }

  private async headers(product: Product) {
    return {
      Authorization: `Bearer ${await this.tokens[product].get()}`,
      "X-Target-Environment": this.config.targetEnvironment,
      "Ocp-Apim-Subscription-Key": this.config[product].subscriptionKey,
      "Content-Type": "application/json",
    };
  }

  private async fetchToken(product: Product) {
    const { apiUser, apiKey, subscriptionKey } = this.config[product];
    const res = await providerFetch("mtn", `${this.config.baseUrl}/${product}/token/`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiUser}:${apiKey}`).toString("base64")}`,
        "Ocp-Apim-Subscription-Key": subscriptionKey,
      },
    });
    const body = (await res.json()) as { access_token: string; expires_in: number };
    return { token: body.access_token, expiresInSec: body.expires_in };
  }
}
