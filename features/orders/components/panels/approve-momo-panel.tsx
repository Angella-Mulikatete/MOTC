import { Smartphone } from "lucide-react";
import { networkCopy } from "@/features/trade/trade.content";
import { formatMoney } from "@/lib/format";
import type { PanelProps } from "./panel-props";
import { Countdown } from "./countdown";
import { PanelFrame, SafetyNote } from "./panel-frame";

/** Buy, pending: the user approves the MoMo collection prompt on their phone. */
export function ApproveMomoPanel({ order }: PanelProps) {
  return (
    <PanelFrame icon={Smartphone} title="Check your phone">
      <p className="text-base leading-relaxed text-fg-4">
        We sent a {networkCopy[order.network].label} payment prompt to{" "}
        <span className="font-mono text-strong">{order.phoneMasked}</span>. Enter your PIN on your phone to pay{" "}
        <span className="font-semibold text-strong">{formatMoney(order.quote.youPay)}</span>.
      </p>
      <Countdown until={order.quote.expiresAt} label="Prompt expires in" />
      <SafetyNote>Only enter your PIN in the prompt on your phone. We will never ask for it here or by call.</SafetyNote>
    </PanelFrame>
  );
}
