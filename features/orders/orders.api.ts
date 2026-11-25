import { apiRequest } from "@/lib/api-client";
import {
  createOrderResponse,
  createQuoteResponse,
  ordersResponse,
  publicOrder,
  type CreateOrderRequest,
  type CreateQuoteRequest,
} from "./order.contract";

export const createQuote = (input: CreateQuoteRequest) =>
  apiRequest("/api/quotes", createQuoteResponse, { method: "POST", json: input });

export const createOrder = (input: CreateOrderRequest, idempotencyKey: string) =>
  apiRequest("/api/orders", createOrderResponse, {
    method: "POST",
    json: input,
    headers: { "Idempotency-Key": idempotencyKey },
  });

export const fetchOrder = (ref: string) =>
  apiRequest(`/api/orders/${encodeURIComponent(ref)}`, publicOrder, { cache: "no-store" });

export const fetchOrders = async (refs: string[]) =>
  (await apiRequest(`/api/orders?refs=${refs.map(encodeURIComponent).join(",")}`, ordersResponse, { cache: "no-store" }))
    .orders;

export const orderStreamUrl = (ref: string) => `/api/orders/${encodeURIComponent(ref)}/stream`;

export const orderQueryKey = (ref: string) => ["order", ref] as const;
