import type { OrderStatus } from "@/core/orders";
import { cn } from "@/lib/utils";

const tone: Partial<Record<OrderStatus, string>> = {
  NEEDS_REVIEW: "bg-danger-bg text-destructive",
  FAILED: "bg-danger-bg text-destructive",
  COMPLETED: "bg-success-bg text-success-fg",
  REFUNDED: "bg-muted text-muted-foreground",
  EXPIRED: "bg-muted text-muted-foreground",
  AWAITING_PAYMENT: "bg-buy-bg text-buy-fg",
};

/** Raw internal status (ops need the exact state, not the customer-facing stage). */
export function AdminStatus({ status }: { status: OrderStatus }) {
  return (
    <span className={cn("rounded-md px-2 py-1 font-mono text-xs font-semibold whitespace-nowrap", tone[status] ?? "bg-sell-bg text-sell-fg")}>
      {status}
    </span>
  );
}

const time = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: "Africa/Kampala" });

/** Ops timestamps are shown in Kampala time, explicitly. */
export const kampalaTime = (iso: string) => `${time.format(new Date(iso))} EAT`;
