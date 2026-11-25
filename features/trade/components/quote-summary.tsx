"use client";

import { createPricing } from "@/core/trade/pricing";
import type { Money } from "@/core/trade/types";
import { EMPTY_VALUE, formatMoney, formatNumber } from "@/lib/format";
import { useQuotePreview } from "../hooks/use-quote-preview";
import { sideCopy } from "../trade.content";

const show = (value: number | undefined) => (value === undefined ? EMPTY_VALUE : formatNumber(value));
const showMoney = (money: Money | undefined) => (money ? formatMoney(money) : EMPTY_VALUE);
/** UGX totals sit under a "(UGX)" label, so they print without the unit. */
const showTotal = (money: Money | undefined) =>
  money?.currency === "UGX" ? show(money.value) : showMoney(money);

export function QuoteSummary() {
  const { quote, side } = useQuotePreview();
  const feePercent = createPricing(side).feeBps / 100;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-warning-line bg-warning-bg px-5 py-[18px]">
      <div className="flex items-baseline justify-between gap-3 border-b border-warning-line pb-3">
        <span className="text-sm text-warning-fg">You receive</span>
        <span className="font-mono text-[22px] font-semibold text-brand-text" aria-live="polite">
          {showMoney(quote?.youReceive)}
        </span>
      </div>
      <dl className="flex flex-col gap-2 text-sm">
        <Row label="Bitcoin value (UGX)" value={show(quote?.valueUgx)} />
        <Row label={`Service fee (${feePercent}%)`} value={show(quote?.feeUgx)} />
        <Row label={sideCopy[side].payLabel} value={showTotal(quote?.youPay)} strong />
      </dl>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between font-semibold" : "flex justify-between"}>
      <dt className={strong ? undefined : "text-warning-fg"}>{label}</dt>
      <dd className="font-mono">{value}</dd>
    </div>
  );
}
