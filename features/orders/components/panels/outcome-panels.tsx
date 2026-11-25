import { CircleAlert, RotateCcw, TimerOff } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PanelFrame } from "./panel-frame";
import type { PanelProps } from "./panel-props";

export function ExpiredPanel() {
  return (
    <PanelFrame icon={TimerOff} tone="muted" title="The payment window closed">
      <p className="text-base leading-relaxed text-fg-4">
        No payment arrived before the rate lock ended, so nothing was charged. Start again to get a fresh rate.
      </p>
      <Button asChild className="h-12 rounded-full bg-brand font-bold text-brand-foreground hover:bg-brand/90">
        <Link href="/#trade">Get a new quote</Link>
      </Button>
    </PanelFrame>
  );
}

export function AttentionPanel({ order }: PanelProps) {
  return (
    <PanelFrame icon={CircleAlert} tone="danger" title="This order needs a closer look">
      <p className="text-base leading-relaxed text-fg-4">
        Something didn’t settle as expected, so we paused it instead of guessing. The desk has been alerted. Contact
        support with reference <span className="font-mono text-strong">{order.ref}</span> and we’ll complete or refund it.
      </p>
      <Button asChild variant="outline" className="h-12 rounded-full border-input bg-transparent dark:bg-transparent">
        <Link href={`/support?ref=${order.ref}`}>Contact support</Link>
      </Button>
    </PanelFrame>
  );
}

export function RefundedPanel() {
  return (
    <PanelFrame icon={RotateCcw} tone="muted" title="Refund sent">
      <p className="text-base leading-relaxed text-fg-4">
        We returned your payment to where it came from. Contact support if it hasn’t arrived.
      </p>
    </PanelFrame>
  );
}
