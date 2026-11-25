import { Loader2 } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { PanelFrame } from "./panel-frame";
import type { PanelProps } from "./panel-props";

/** Confirming: incoming leg confirmed, payout in flight. */
export function ProcessingPanel({ order }: PanelProps) {
  const destination = order.side === "buy" ? order.lightningAddress : order.phoneMasked;

  return (
    <PanelFrame icon={Loader2} iconClassName="animate-spin" title="Almost there">
      <p className="text-base leading-relaxed text-fg-4">
        We confirmed your payment and are sending{" "}
        <span className="font-semibold text-strong">{formatMoney(order.quote.youReceive)}</span> to{" "}
        <span className="font-mono text-strong">{destination}</span>. This page updates by itself.
      </p>
    </PanelFrame>
  );
}
