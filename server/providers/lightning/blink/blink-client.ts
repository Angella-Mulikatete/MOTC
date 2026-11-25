import { ProviderError, providerFetch } from "../../provider-error";

export interface BlinkConfig {
  url: string;
  apiKey: string;
  walletId: string;
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

/** Minimal GraphQL client for Blink (https://dev.blink.sv). Auth via X-API-KEY. */
export class BlinkClient {
  constructor(private readonly config: BlinkConfig) {}

  get walletId() {
    return this.config.walletId;
  }

  async request<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const res = await providerFetch("blink", this.config.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-KEY": this.config.apiKey },
      body: JSON.stringify({ query, variables }),
    });
    const body = (await res.json()) as GraphQLResponse<T>;
    if (body.errors?.length) throw new ProviderError("blink", body.errors.map((e) => e.message).join("; "), false);
    if (!body.data) throw new ProviderError("blink", "empty response", true);
    return body.data;
  }
}

/** Blink mutations report business errors in `errors` on the payload, not at the top level. */
export function assertNoPayloadErrors(errors: { message: string }[] | undefined, operation: string) {
  if (errors?.length) throw new ProviderError("blink", `${operation}: ${errors.map((e) => e.message).join("; ")}`, false);
}
