import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { orderRefFrom } from "@/core/orders";
import { HttpError } from "@/server/lib/http";
import type { CallbackSource } from "./callback-source";
import { verifySvixSignature } from "./svix-signature";

const sameSecret = (given: string | null, expected: string) =>
  !!given && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));

/**
 * MTN and Airtel don't sign callbacks in a way we can verify yet, so the registered
 * callback URL carries a secret token (?token=…). Unset token = accept (sandbox convenience);
 * the status query is still the only thing that moves an order.
 */
const tokenAuth = (token: string | undefined) => (request: Request) =>
  !token || sameSecret(new URL(request.url).searchParams.get("token"), token);

const parseOrThrow = <T>(schema: z.ZodType<T>, payload: unknown) => {
  const result = schema.safeParse(payload);
  if (!result.success) throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid callback");
  return result.data;
};

const refString = (label: string) =>
  z.string().refine((v) => !!orderRefFrom(v), `${label} is not an order reference`);

/** MTN sends the transaction back with our reference as externalId. */
export const mtnSource = (token?: string): CallbackSource => ({
  provider: "mtn",
  kind: "momo",
  authenticate: tokenAuth(token),
  parse(payload) {
    const body = parseOrThrow(
      z.object({ externalId: refString("externalId"), status: z.string().optional(), financialTransactionId: z.string().optional() }),
      payload,
    );
    return {
      eventId: [body.externalId, body.status ?? "", body.financialTransactionId ?? ""].join(":"),
      orderRef: orderRefFrom(body.externalId),
    };
  },
});

/** Airtel echoes our transaction id (e.g. MOTC-7KQ2X9-C) with a status code. */
export const airtelSource = (token?: string): CallbackSource => ({
  provider: "airtel",
  kind: "momo",
  authenticate: tokenAuth(token),
  parse(payload) {
    const { transaction } = parseOrThrow(
      z.object({
        transaction: z.object({ id: refString("transaction.id"), status_code: z.string().optional(), airtel_money_id: z.string().optional() }),
      }),
      payload,
    );
    return {
      eventId: [transaction.id, transaction.status_code ?? "", transaction.airtel_money_id ?? ""].join(":"),
      orderRef: orderRefFrom(transaction.id),
    };
  },
});

/** Blink (via Svix): only incoming Lightning payments matter; they identify the invoice by payment hash. */
export const blinkSource = (secret?: string): CallbackSource => ({
  provider: "blink",
  kind: "lightning",
  // Unlike MTN/Airtel, Blink signs deliveries, so a missing secret means "reject everything".
  authenticate: (request, raw) =>
    !!secret &&
    verifySvixSignature(
      secret,
      { id: request.headers.get("svix-id"), timestamp: request.headers.get("svix-timestamp"), signature: request.headers.get("svix-signature") },
      raw,
    ),
  parse(payload, request) {
    const body = parseOrThrow(
      z.object({
        eventType: z.string(),
        transaction: z.object({ initiationVia: z.object({ paymentHash: z.string().optional() }).optional() }).optional(),
      }),
      payload,
    );
    if (body.eventType !== "receive.lightning") return undefined;
    const paymentHash = body.transaction?.initiationVia?.paymentHash;
    if (!paymentHash) return undefined;
    return { eventId: request.headers.get("svix-id")!, paymentHash };
  },
});
