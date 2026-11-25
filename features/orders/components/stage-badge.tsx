import type { OrderStage } from "@/core/orders";
import { cn } from "@/lib/utils";
import { stageLabel } from "../order.content";

// Same colour language as the design: amber pending, blue confirming, green completed.
const tones: Record<OrderStage, string> = {
  pending: "bg-buy-bg text-buy-fg",
  confirming: "bg-sell-bg text-sell-fg",
  completed: "bg-success-bg text-success-fg",
  expired: "bg-muted text-muted-foreground",
  attention: "bg-danger-bg text-destructive",
  refunded: "bg-muted text-muted-foreground",
};

export function StageBadge({ stage, className }: { stage: OrderStage; className?: string }) {
  return (
    <span className={cn("rounded-full px-[11px] py-[7px] text-[13px] font-semibold whitespace-nowrap", tones[stage], className)}>
      {stageLabel[stage]}
    </span>
  );
}
