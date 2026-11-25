import { Check } from "lucide-react";
import { PROGRESS_STAGES } from "@/core/orders";
import { cn } from "@/lib/utils";
import type { PublicOrder } from "../order.contract";
import { timelineCopy } from "../order.content";

/** Pending → Confirming → Completed. Only rendered while the order is on that path. */
export function OrderTimeline({ order }: { order: PublicOrder }) {
  const current = PROGRESS_STAGES.indexOf(order.stage as (typeof PROGRESS_STAGES)[number]);
  if (current === -1) return null;

  return (
    <ol aria-label="Order progress" className="flex flex-col gap-0 sm:flex-row">
      {PROGRESS_STAGES.map((stage, i) => {
        const done = i < current || order.stage === "completed";
        const active = i === current && !done;
        const { label, detail } = timelineCopy[order.side][stage];
        return (
          <li key={stage} aria-current={active ? "step" : undefined} className="flex flex-1 gap-3 pb-5 sm:flex-col sm:pb-0">
            <div className="flex items-center gap-3 sm:w-full">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full border-2 font-mono text-sm font-bold",
                  done && "border-brand bg-brand text-brand-foreground",
                  active && "border-brand bg-warning-bg text-brand-text shadow-[0_0_0_6px_var(--glow)]",
                  !done && !active && "border-input bg-card text-muted-foreground",
                )}
              >
                {done ? <Check aria-hidden="true" className="size-4" /> : i + 1}
              </span>
              {i < PROGRESS_STAGES.length - 1 && (
                <span aria-hidden="true" className={cn("hidden h-0.5 flex-1 rounded-full sm:block", done ? "bg-brand" : "bg-border")} />
              )}
            </div>
            <div className="flex flex-col gap-1 sm:pr-4">
              <span className={cn("font-semibold", !done && !active && "text-muted-foreground")}>{label}</span>
              <span className="text-sm text-muted-foreground">{detail}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
