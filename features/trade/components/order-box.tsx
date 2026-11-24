"use client";

import { ArrowRight } from "lucide-react";
import { FormProvider, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useOrderForm } from "../hooks/use-order-form";
import { AmountField } from "./amount-field";
import { FlipSideButton } from "./flip-side-button";
import { LightningAddressField } from "./lightning-address-field";
import { NetworkPicker } from "./network-picker";
import { PhoneField } from "./phone-field";
import { QuoteSummary } from "./quote-summary";
import { SideTabs } from "./side-tabs";

export function OrderBox() {
  const form = useOrderForm();
  const side = useWatch({ control: form.control, name: "side" });

  // Order creation (POST /api/orders → /order/[ref]) is wired in with the order screen.
  const onSubmit = form.handleSubmit(() => {});

  return (
    <FormProvider {...form}>
      <div className="flex flex-col gap-3.5">
        <Card className="gap-0 overflow-hidden rounded-3xl py-0 shadow-[0_30px_80px_rgba(0,0,0,0.35)] ring-0 border border-border">
          <SideTabs />
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-[18px] px-5 pt-6 pb-7 sm:px-7">
            <AmountField />
            <QuoteSummary />
            <NetworkPicker />
            {side === "buy" && <LightningAddressField />}
            <PhoneField />
            <Button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="h-14 rounded-full bg-brand text-[17px] font-bold text-brand-foreground hover:bg-brand/90"
            >
              Continue <ArrowRight aria-hidden="true" className="size-[18px]" />
            </Button>
          </form>
        </Card>
        <FlipSideButton />
      </div>
    </FormProvider>
  );
}
