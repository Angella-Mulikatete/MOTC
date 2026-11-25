"use client";

import { Controller, useFormContext } from "react-hook-form";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { StatusDot } from "@/components/shared/status-dot";
import { NETWORKS } from "@/core/trade/types";
import type { OrderFormValues } from "../order-form.schema";
import { networkCopy } from "../trade.content";

const options = NETWORKS.map((network) => ({
  value: network,
  label: (
    <>
      <StatusDot tone={network} className="size-3" />
      {networkCopy[network].label}
    </>
  ),
}));

export function NetworkPicker() {
  const { control } = useFormContext<OrderFormValues>();

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-medium text-fg-4">Mobile money network</legend>
      <Controller
        name="network"
        control={control}
        render={({ field }) => (
          <SegmentedControl
            variant="cards"
            aria-label="Mobile money network"
            value={field.value}
            onValueChange={field.onChange}
            options={options}
          />
        )}
      />
    </fieldset>
  );
}
