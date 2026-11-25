import { Masked } from "@/components/shared/masked";
import { formatNumber } from "@/lib/format";
import type { TransactionStats } from "../transactions.model";

export function StatsCard({ stats, hidden }: { stats: TransactionStats; hidden: boolean }) {
  const items = [
    { label: "Orders", value: formatNumber(stats.count), sensitive: false },
    { label: "Bought", value: `${formatNumber(stats.boughtSats)} sats`, sensitive: true },
    { label: "Sold", value: `${formatNumber(stats.soldSats)} sats`, sensitive: true },
  ];

  return (
    <dl className="grid grid-cols-3 gap-3 rounded-[18px] border border-border bg-card p-[18px] sm:p-6">
      {items.map(({ label, value, sensitive }) => (
        <div key={label} className="flex min-w-0 flex-col gap-1.5">
          <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
          <dd className="truncate font-mono text-lg font-semibold sm:text-2xl">
            <Masked hidden={sensitive && hidden}>{value}</Masked>
          </dd>
        </div>
      ))}
    </dl>
  );
}
