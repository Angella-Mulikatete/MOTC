"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { FormProvider, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useOrderForm } from "../hooks/use-order-form";
import { useStartOrder } from "../hooks/use-start-order";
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

  const startOrder = useStartOrder();
  const onSubmit = form.handleSubmit((values) => startOrder.mutate(values));
  const busy = startOrder.isPending || startOrder.isSuccess;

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
            {startOrder.error && (
              <p role="alert" className="rounded-xl border border-danger-line bg-danger-bg px-4 py-3 text-sm text-destructive">
                {startOrder.error.message}
              </p>
            )}
            <Button
              type="submit"
              disabled={busy}
              className="h-14 rounded-full bg-brand text-[17px] font-bold text-brand-foreground hover:bg-brand/90"
            >
              {busy ? (
                <>
                  <Loader2 aria-hidden="true" className="size-[18px] animate-spin" /> Locking your rate…
                </>
              ) : (
                <>
                  Continue <ArrowRight aria-hidden="true" className="size-[18px]" />
                </>
              )}
            </Button>
          </form>
        </Card>
        <FlipSideButton />
      </div>
    </FormProvider>
  );
}
