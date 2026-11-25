"use client";

import { StatusDot } from "@/components/shared/status-dot";
import { EMPTY_VALUE, formatNumber } from "@/lib/format";
import { useRates } from "./use-rates";

export function RatePill() {
  const { data } = useRates();

  return (
    <div className="flex items-center gap-2 rounded-full border border-line bg-pill px-3.5 py-2.5">
      <StatusDot tone="live" />
      <span className="text-[13px] text-muted-foreground">BTC/UGX</span>
      <span className="min-w-[11ch] font-mono text-[13px] font-semibold tabular-nums" aria-live="polite">
        {data ? formatNumber(data.ugxPerBtc) : EMPTY_VALUE}
      </span>
    </div>
  );
}
