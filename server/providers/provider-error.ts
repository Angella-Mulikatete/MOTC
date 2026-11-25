/** A provider call failed. `retryable` tells jobs whether trying again can help. */
export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    message: string,
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super(`[${provider}] ${message}`);
    this.name = "ProviderError";
  }
}

const TIMEOUT_MS = 15_000;

/** fetch with a timeout; network errors and 5xx/429 are retryable, other 4xx are not. */
export async function providerFetch(provider: string, url: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new ProviderError(provider, `request failed: ${(error as Error).message}`, true);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const retryable = res.status >= 500 || res.status === 429;
    throw new ProviderError(provider, `HTTP ${res.status} ${body.slice(0, 300)}`, retryable, res.status);
  }
  return res;
}
