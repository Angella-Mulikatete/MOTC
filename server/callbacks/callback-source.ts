import type { CallbackProvider } from "./provider-event-repository";

/** What a callback tells us, once parsed. Never a status we act on: only what to re-check. */
export interface ParsedCallback {
  /** Dedupe key for this delivery. */
  eventId: string;
  /** Mobile money callbacks carry our reference back. */
  orderRef?: string;
  /** Lightning callbacks identify the invoice instead. */
  paymentHash?: string;
}

/** Strategy for one provider's callback format. */
export interface CallbackSource {
  readonly provider: CallbackProvider;
  /** True if the request really comes from the provider (signature or shared secret). */
  authenticate(request: Request, rawBody: string): boolean;
  /** Undefined for valid but irrelevant events (stored, then ignored). Throws on malformed bodies. */
  parse(payload: unknown, request: Request): ParsedCallback | undefined;
  /** Which workflow check this provider's callbacks should trigger. */
  readonly kind: "momo" | "lightning";
}
