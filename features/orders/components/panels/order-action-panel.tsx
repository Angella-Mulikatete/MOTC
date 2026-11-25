import type { ReactNode } from "react";
import type { OrderStage } from "@/core/orders";
import type { Side } from "@/core/trade/types";
import type { PublicOrder } from "../../order.contract";
import { ApproveMomoPanel } from "./approve-momo-panel";
import { CompletedPanel } from "./completed-panel";
import { AttentionPanel, ExpiredPanel, RefundedPanel } from "./outcome-panels";
import { PayInvoicePanel } from "./pay-invoice-panel";
import type { PanelProps } from "./panel-props";
import { ProcessingPanel } from "./processing-panel";

type Render = (order: PublicOrder) => ReactNode;

// Factory table: (stage, side) → the panel that tells the user what to do next.
const panels: Record<OrderStage, Render | Record<Side, Render>> = {
  pending: {
    buy: (order) => <ApproveMomoPanel order={order} />,
    sell: (order) => <PayInvoicePanel order={order} />,
  },
  confirming: (order) => <ProcessingPanel order={order} />,
  completed: (order) => <CompletedPanel order={order} />,
  expired: () => <ExpiredPanel />,
  attention: (order) => <AttentionPanel order={order} />,
  refunded: () => <RefundedPanel />,
};

export function OrderActionPanel({ order }: PanelProps) {
  const entry = panels[order.stage];
  const render = typeof entry === "function" ? entry : entry[order.side];
  return render(order);
}
