import { createHash } from "node:crypto";

/**
 * Deterministic UUID (v4 layout) from our reference. Retrying the same leg reuses
 * the same id, so the provider rejects the duplicate instead of charging twice.
 */
export function referenceUuid(reference: string): string {
  const h = createHash("sha256").update(reference).digest();
  h[6] = (h[6] & 0x0f) | 0x40; // version 4
  h[8] = (h[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = h.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
