import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { CopyButton } from "@/components/shared/copy-button";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { PanelFrame } from "./panel-frame";
import type { PanelProps } from "./panel-props";

export function CompletedPanel({ order }: PanelProps) {
  return (
    <PanelFrame icon={CircleCheck} tone="success" title={`${formatMoney(order.quote.youReceive)} delivered`}>
      <p className="text-base leading-relaxed text-fg-4">
        {order.side === "buy"
          ? `Sent over Lightning to ${order.lightningAddress}.`
          : `Paid to your mobile money number ${order.phoneMasked}.`}
      </p>
      {order.preimage && (
        <div className="flex flex-col gap-2">
          <span className="text-sm text-muted-foreground">Payment proof (preimage)</span>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-xl border border-input bg-background px-4 py-3 font-mono text-[13px]">
              {order.preimage}
            </code>
            <CopyButton value={order.preimage} label="Copy payment proof" className="size-11 rounded-xl" />
          </div>
        </div>
      )}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Button asChild className="h-12 rounded-full bg-brand font-bold text-brand-foreground hover:bg-brand/90">
          <Link href="/#trade">Start another order</Link>
        </Button>
        <Button asChild variant="outline" className="h-12 rounded-full border-input bg-transparent dark:bg-transparent">
          <Link href="/transactions">View my orders</Link>
        </Button>
      </div>
    </PanelFrame>
  );
}
