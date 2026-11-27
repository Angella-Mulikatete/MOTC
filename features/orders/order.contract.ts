import { z } from "zod";
import { ORDER_STAGES, ORDER_STATUSES } from "@/core/orders";
import { AMOUNT_UNITS, NETWORKS, SIDES } from "@/core/trade/types";
import { isLightningAddress, isLocalLightningAddress, isUgandanMsisdn } from "@/core/trade/validation";

// Request/response contracts shared by route handlers and the client.

export const createQuoteRequest = z.object({
  side: z.enum(SIDES),
  amount: z.number().int().positive(),
  unit: z.enum(AMOUNT_UNITS),
});
export type CreateQuoteRequest = z.infer<typeof createQuoteRequest>;

export const createQuoteResponse = z.object({ id: z.string(), expiresAt: z.iso.datetime() });

export const createOrderRequest = z.object({
  quoteId: z.string().min(1),
  network: z.enum(NETWORKS),
  phone: z.string().refine(isUgandanMsisdn, { error: "Invalid mobile number" }),
  lightningAddress: z
    .string()
    .trim()
    // Local addresses only pass here; POST /api/orders refuses them unless LNURL_ALLOW_HTTP is on.
    .refine((v) => isLightningAddress(v) || isLocalLightningAddress(v), { error: "Invalid Lightning address" })
    .optional(),
});
export type CreateOrderRequest = z.infer<typeof createOrderRequest>;

export const createOrderResponse = z.object({ ref: z.string() });

const money = z.object({ currency: z.enum(["UGX", "SATS"]), value: z.number() });

/** What the browser may see about an order: no raw phone, no internal ids. */
export const publicOrder = z.object({
  ref: z.string(),
  side: z.enum(SIDES),
  status: z.enum(ORDER_STATUSES),
  stage: z.enum(ORDER_STAGES),
  network: z.enum(NETWORKS),
  phoneMasked: z.string(),
  lightningAddress: z.string().optional(),
  quote: z.object({
    rateUgxPerBtc: z.number(),
    feeBps: z.number(),
    valueUgx: z.number(),
    feeUgx: z.number(),
    sats: z.number(),
    youPay: money,
    youReceive: money,
    expiresAt: z.iso.datetime(),
  }),
  invoice: z.object({ bolt11: z.string(), expiresAt: z.iso.datetime() }).optional(),
  preimage: z.string().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PublicOrder = z.infer<typeof publicOrder>;

export const ordersResponse = z.object({ orders: z.array(publicOrder) });

export const apiError = z.object({ error: z.string() });
