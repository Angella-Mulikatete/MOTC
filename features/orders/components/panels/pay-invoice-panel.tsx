import { ExternalLink, Zap } from "lucide-react";
import { CopyButton } from "@/components/shared/copy-button";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { InvoiceQr } from "../invoice-qr";
import { Countdown } from "./countdown";
import { PanelFrame, SafetyNote } from "./panel-frame";
import type { PanelProps } from "./panel-props";

/** Sell, pending: the user pays the desk's Lightning invoice. */
export function PayInvoicePanel({ order }: PanelProps) {
  const invoice = order.invoice;
  if (!invoice) return null;

  return (
    <PanelFrame icon={Zap} title={`Pay ${formatMoney(order.quote.youPay)}`}>
      <p className="text-base leading-relaxed text-fg-4">
        Scan with any Lightning wallet, or open it on this phone. The amount is fixed in the invoice.
      </p>
      <InvoiceQr bolt11={invoice.bolt11} />
      <Countdown until={invoice.expiresAt} label="Invoice expires in" />
      <p className="truncate rounded-xl border border-input bg-background px-4 py-3 font-mono text-[13px] text-muted-foreground">
        {invoice.bolt11}
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <CopyButton value={invoice.bolt11} label="Copy invoice" showLabel className="h-12 rounded-full" />
        <Button asChild className="h-12 rounded-full bg-brand font-bold text-brand-foreground hover:bg-brand/90">
          <a href={`lightning:${invoice.bolt11}`}>
            Open in wallet <ExternalLink aria-hidden="true" />
          </a>
        </Button>
      </div>
      <SafetyNote>Pay only from a wallet you control, and before the countdown ends.</SafetyNote>
    </PanelFrame>
  );
}
