"use client";

import { ArrowDownUp } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import type { OrderFormValues } from "../order-form.schema";
import { sideCopy } from "../trade.content";

export function FlipSideButton() {
  const { control, setValue, clearErrors } = useFormContext<OrderFormValues>();
  const side = useWatch({ control, name: "side" });

  const flip = () => {
    setValue("side", side === "buy" ? "sell" : "buy");
    clearErrors("lightningAddress");
  };

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={flip}
      className="h-11 self-center px-3 text-sm font-normal text-fg-4 hover:bg-transparent hover:text-strong dark:hover:bg-transparent"
    >
      <ArrowDownUp aria-hidden="true" />
      {sideCopy[side].flipLabel}
    </Button>
  );
}
