import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StageBadge } from "@/features/orders/components/stage-badge";

const STAGES = ["pending", "confirming", "completed"] as const;

export function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 px-3 py-12 text-center">
      <span className="flex size-[72px] items-center justify-center rounded-[22px] border border-warning-line bg-warning-bg">
        <ReceiptText aria-hidden="true" className="size-8 text-brand-text" />
      </span>
      <h2 className="font-heading text-xl font-bold">{filtered ? "No orders match this filter" : "No orders yet"}</h2>
      <p className="max-w-xs text-[15px] leading-[1.55] text-muted-foreground">
        Orders you place with the desk are saved on this device. Each one moves through three stages:
      </p>
      <ol aria-label="Order stages" className="flex flex-wrap items-center justify-center gap-2">
        {STAGES.map((stage, i) => (
          <li key={stage} className="flex items-center gap-2">
            {i > 0 && (
              <span aria-hidden="true" className="text-placeholder">
                →
              </span>
            )}
            <StageBadge stage={stage} />
          </li>
        ))}
      </ol>
      <Button asChild className="mt-2 h-auto rounded-[14px] bg-brand px-6 py-[15px] text-[15px] font-bold text-brand-foreground hover:bg-brand/90">
        <Link href="/#trade">Place your first order</Link>
      </Button>
    </div>
  );
}
