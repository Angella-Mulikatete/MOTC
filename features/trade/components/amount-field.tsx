"use client";

import { Controller, useFormContext, useWatch } from "react-hook-form";
import { FieldError, fieldErrorId } from "@/components/shared/help-field";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AMOUNT_UNITS } from "@/core/trade/types";
import { formatNumber, parseDigits } from "@/lib/format";
import type { OrderFormValues } from "../order-form.schema";
import { sideCopy, unitCopy } from "../trade.content";

const ID = "amount";
const unitOptions = AMOUNT_UNITS.map((unit) => ({ value: unit, label: unitCopy[unit] }));

export function AmountField() {
  const { control } = useFormContext<OrderFormValues>();
  const side = useWatch({ control, name: "side" });

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={ID} className="text-sm font-medium text-fg-4">
        {sideCopy[side].amountLabel}
      </Label>
      <Controller
        name="amount"
        control={control}
        render={({ field, fieldState }) => (
          <>
            <div className="flex gap-2">
              <Input
                id={ID}
                ref={field.ref}
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
                value={field.value ? formatNumber(field.value) : ""}
                onChange={(e) => field.onChange(parseDigits(e.target.value))}
                onBlur={field.onBlur}
                aria-invalid={fieldState.invalid}
                aria-describedby={fieldState.error ? fieldErrorId(ID) : undefined}
                className="h-auto min-w-0 flex-1 rounded-xl bg-background px-4 py-3 font-mono text-2xl font-semibold text-strong md:text-2xl dark:bg-background"
              />
              <Controller
                name="unit"
                control={control}
                render={({ field: unit }) => (
                  <SegmentedControl
                    variant="compact"
                    aria-label="Amount unit"
                    value={unit.value}
                    onValueChange={unit.onChange}
                    options={unitOptions}
                    className="shrink-0"
                  />
                )}
              />
            </div>
            <FieldError id={fieldErrorId(ID)} message={fieldState.error?.message} />
          </>
        )}
      />
    </div>
  );
}
