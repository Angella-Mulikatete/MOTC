import { networkCopy } from "@/features/trade/trade.content";
import { formatMoney, formatNumber } from "@/lib/format";
import type { PublicOrder } from "../order.contract";

export function OrderSummary({ order }: { order: PublicOrder }) {
  const { quote } = order;
  const rows: [string, string][] = [
    ["You pay", formatMoney(quote.youPay)],
    ["You receive", formatMoney(quote.youReceive)],
    ["Bitcoin value", `${formatNumber(quote.valueUgx)} UGX`],
    [`Service fee (${quote.feeBps / 100}%)`, `${formatNumber(quote.feeUgx)} UGX`],
    ["Locked rate", `1 BTC = ${formatNumber(quote.rateUgxPerBtc)} UGX`],
    ["Network", networkCopy[order.network].label],
    [order.side === "buy" ? "Paying from" : "Paid to", order.phoneMasked],
  ];
  if (order.lightningAddress) rows.push(["Lightning address", order.lightningAddress]);

  return (
    <section aria-labelledby="summary-title" className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <h2 id="summary-title" className="mb-4 font-heading text-[22px] font-bold">
        Order summary
      </h2>
      <dl className="flex flex-col">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-line py-3 text-[15px] last:border-0">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-mono break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
