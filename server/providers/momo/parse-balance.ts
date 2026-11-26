import { ProviderError } from "../provider-error";

/** Balance fields arrive as strings; a missing or garbled one is a provider error, never 0. */
export function parseBalance(provider: string, value: unknown): number {
  const amount = typeof value === "string" || typeof value === "number" ? Number(value) : Number.NaN;
  if (value === "" || !Number.isFinite(amount)) throw new ProviderError(provider, `unreadable balance ${JSON.stringify(value)}`, true);
  return amount;
}
