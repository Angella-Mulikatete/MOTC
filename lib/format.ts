import type { Money } from "@/core/trade/types";

const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const EMPTY_VALUE = "—";

export const formatNumber = (value: number) => integer.format(value);

export function formatMoney({ currency, value }: Money) {
  return `${formatNumber(value)} ${currency === "SATS" ? "sats" : "UGX"}`;
}

/** Parses user-typed digits ("200,000") into an integer. */
export const parseDigits = (input: string) => Number(input.replace(/\D/g, "")) || 0;
