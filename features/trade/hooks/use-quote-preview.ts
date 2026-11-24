"use client";

import { useMemo } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { previewQuote } from "@/core/trade/pricing";
import { useRates } from "@/features/rates/use-rates";
import type { OrderFormValues } from "../order-form.schema";

/** Live quote for the current form values, priced with the shared core strategies. */
export function useQuotePreview() {
  const { control } = useFormContext<OrderFormValues>();
  const [side, amount, unit] = useWatch({ control, name: ["side", "amount", "unit"] });
  const { data: rates } = useRates();
  const rateUgxPerBtc = rates?.ugxPerBtc ?? 0;

  const quote = useMemo(
    () => previewQuote({ side, amount, unit, rateUgxPerBtc }),
    [side, amount, unit, rateUgxPerBtc],
  );

  return { quote, side };
}
