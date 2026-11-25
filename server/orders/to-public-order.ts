import { toStage, type Order } from "@/core/orders";
import type { PublicOrder } from "@/features/orders/order.contract";

/** 256772123456 → 07•• ••• 456 */
export function maskMsisdn(msisdn: string) {
  const local = `0${msisdn.slice(-9)}`;
  return `${local.slice(0, 2)}•• ••• ${local.slice(-3)}`;
}

export function toPublicOrder(order: Order): PublicOrder {
  const { quote } = order;
  return {
    ref: order.ref,
    side: order.side,
    status: order.status,
    stage: toStage(order.status),
    network: order.network,
    phoneMasked: maskMsisdn(order.msisdn),
    lightningAddress: order.lightningAddress,
    quote: {
      rateUgxPerBtc: quote.rateUgxPerBtc,
      feeBps: quote.feeBps,
      valueUgx: quote.valueUgx,
      feeUgx: quote.feeUgx,
      sats: quote.sats,
      youPay: quote.youPay,
      youReceive: quote.youReceive,
      expiresAt: quote.expiresAt,
    },
    invoice: order.invoice && { bolt11: order.invoice.bolt11, expiresAt: order.invoice.expiresAt },
    preimage: order.preimage,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}
