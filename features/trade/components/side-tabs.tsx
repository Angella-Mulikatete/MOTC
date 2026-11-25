"use client";

import { Controller, useFormContext } from "react-hook-form";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { SIDES } from "@/core/trade/types";
import type { OrderFormValues } from "../order-form.schema";
import { sideCopy } from "../trade.content";

const options = SIDES.map((side) => ({ value: side, label: sideCopy[side].tab }));

export function SideTabs() {
  const { control, clearErrors } = useFormContext<OrderFormValues>();

  return (
    <Controller
      name="side"
      control={control}
      render={({ field }) => (
        <SegmentedControl
          variant="tabs"
          aria-label="Order type"
          value={field.value}
          onValueChange={(side) => {
            field.onChange(side);
            clearErrors("lightningAddress");
          }}
          options={options}
          className="border-b border-line"
        />
      )}
    />
  );
}
