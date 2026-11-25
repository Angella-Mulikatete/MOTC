import { ArrowDownLeft, ArrowUpRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Masked } from "@/components/shared/masked";
import { StageBadge } from "@/features/orders/components/stage-badge";
import { formatMoney } from "@/lib/format";
import type { TransactionRow } from "../transactions.model";

const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function OrderRow({ row, hidden }: { row: TransactionRow; hidden: boolean }) {
  const { saved, order } = row;
  const isBuy = saved.side === "buy";
  const Icon = isBuy ? ArrowDownLeft : ArrowUpRight;

  return (
    <Link
      href={`/order/${saved.ref}`}
      className="flex items-center gap-4 rounded-2xl border border-border bg-card px-4 py-4 transition-colors hover:border-input sm:px-5"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-fg-3">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate font-semibold">
          {isBuy ? "Bought " : "Sold "}
          {order ? <Masked hidden={hidden}>{formatMoney(isBuy ? order.quote.youReceive : order.quote.youPay)}</Masked> : "Bitcoin"}
        </span>
        <span className="truncate text-[13px] text-muted-foreground">
          <span className="font-mono">{saved.ref}</span> · {dateFormat.format(new Date(saved.createdAt))}
        </span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {order ? <StageBadge stage={order.stage} /> : <span className="text-[13px] text-muted-foreground">Details unavailable</span>}
        {order && (
          <span className="hidden font-mono text-[13px] text-muted-foreground sm:block">
            <Masked hidden={hidden}>{formatMoney(isBuy ? order.quote.youPay : order.quote.youReceive)}</Masked>
          </span>
        )}
      </div>
      <ChevronRight aria-hidden="true" className="hidden size-5 shrink-0 text-muted-foreground sm:block" />
    </Link>
  );
}
