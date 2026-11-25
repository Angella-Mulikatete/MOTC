import type { OrderStage } from "@/core/orders";
import type { Side } from "@/core/trade/types";

type ProgressStage = "pending" | "confirming" | "completed";

export const sideLabel: Record<Side, string> = { buy: "Buy order", sell: "Sell order" };

export const stageLabel: Record<OrderStage, string> = {
  pending: "Pending",
  confirming: "Confirming",
  completed: "Completed",
  expired: "Expired",
  attention: "Needs attention",
  refunded: "Refunded",
};

export const stageHeadline: Record<Side, Record<OrderStage, string>> = {
  buy: {
    pending: "Approve the payment on your phone",
    confirming: "Payment received. Sending your sats",
    completed: "Your sats have arrived",
    expired: "This order expired",
    attention: "We’re checking this order",
    refunded: "This order was refunded",
  },
  sell: {
    pending: "Pay the Lightning invoice",
    confirming: "Invoice paid. Sending your UGX",
    completed: "Your UGX has been sent",
    expired: "This order expired",
    attention: "We’re checking this order",
    refunded: "This order was refunded",
  },
};

export const timelineCopy: Record<Side, Record<ProgressStage, { label: string; detail: string }>> = {
  buy: {
    pending: { label: "Pending", detail: "Approve the mobile money prompt" },
    confirming: { label: "Confirming", detail: "Payment confirmed, paying your Lightning address" },
    completed: { label: "Completed", detail: "Sats are in your wallet" },
  },
  sell: {
    pending: { label: "Pending", detail: "Pay the Lightning invoice from your wallet" },
    confirming: { label: "Confirming", detail: "Invoice paid, sending mobile money" },
    completed: { label: "Completed", detail: "UGX is on your mobile money" },
  },
};
