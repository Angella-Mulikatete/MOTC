import { createHash } from "node:crypto";
import { isLightningAddress } from "@/core/trade/validation";
import { ProviderError, providerFetch } from "../provider-error";
import { decodeBolt11 } from "./bolt11";

const NAME = "lnurl";

interface PayRequest {
  tag: "payRequest";
  callback: string;
  minSendable: number;
  maxSendable: number;
  metadata: string;
}

type LnurlError = { status: "ERROR"; reason?: string };

const reject = (message: string) => new ProviderError(NAME, message, false);

/** name@localhost:port, accepted only with allowInsecure (local regtest test servers). */
const LOCAL_ADDRESS = /^[a-z0-9._-]+@(localhost|127\.0\.0\.1)(:\d+)?$/i;

/**
 * Turns a Lightning address (LUD-16) into a BOLT11 invoice for an exact amount (LUD-06),
 * verifying everything before the invoice may be paid: amount bounds, the returned
 * invoice's amount, its description hash against the metadata, and its network.
 */
export class LightningAddressResolver {
  constructor(
    /** "bc" mainnet, "tb" testnet/signet, "bcrt" regtest. Invoices for any other network are refused. */
    private readonly network: string,
    /** Allow http:// for local test servers only. */
    private readonly allowInsecure = false,
  ) {}

  async invoiceFor(address: string, sats: number): Promise<string> {
    const local = this.allowInsecure && LOCAL_ADDRESS.test(address.trim());
    if (!isLightningAddress(address) && !local) throw reject(`invalid Lightning address: ${address}`);
    const [name, domain] = address.trim().toLowerCase().split("@");
    const scheme = this.allowInsecure && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(domain) ? "http" : "https";

    const pay = await this.getJson<PayRequest>(`${scheme}://${domain}/.well-known/lnurlp/${name}`);
    if (pay.tag !== "payRequest") throw reject(`${address} is not a pay endpoint`);

    const msat = sats * 1000;
    if (msat < pay.minSendable || msat > pay.maxSendable) {
      throw reject(`${address} accepts ${pay.minSendable / 1000}–${pay.maxSendable / 1000} sats, not ${sats}`);
    }

    const callback = new URL(pay.callback);
    callback.searchParams.set("amount", String(msat));
    const { pr } = await this.getJson<{ pr: string }>(callback.toString());

    const invoice = decodeBolt11(pr);
    if (invoice.amountMsat !== BigInt(msat)) throw reject(`invoice amount ${invoice.amountMsat} msat ≠ ${msat}`);
    if (invoice.network !== this.network) throw reject(`invoice is for network "${invoice.network}", expected "${this.network}"`);
    const metadataHash = createHash("sha256").update(pay.metadata).digest("hex");
    if (invoice.descriptionHash !== metadataHash) throw reject("invoice description hash does not match metadata");
    return pr;
  }

  private async getJson<T>(url: string): Promise<T> {
    const res = await providerFetch(NAME, url, { headers: { Accept: "application/json" } });
    const body = (await res.json()) as T | LnurlError;
    if ((body as LnurlError).status === "ERROR") throw reject((body as LnurlError).reason ?? "LNURL error");
    return body as T;
  }
}
