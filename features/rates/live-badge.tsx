import { StatusDot } from "@/components/shared/status-dot";
import { cn } from "@/lib/utils";

export function LiveBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex items-center gap-1.5 rounded-full bg-success-bg px-[11px] py-[7px] text-xs font-semibold text-success-fg",
        className,
      )}
    >
      <StatusDot tone="live" className="size-[7px]" />
      Live
    </span>
  );
}
