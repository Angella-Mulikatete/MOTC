"use client";

import { useFormContext } from "react-hook-form";
import { bareInputClass, fieldErrorId, HelpField } from "@/components/shared/help-field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { OrderFormValues } from "../order-form.schema";
import { lightningCopy } from "../trade.content";

const ID = "lightning-address";

export function LightningAddressField() {
  const { register, formState } = useFormContext<OrderFormValues>();
  const error = formState.errors.lightningAddress?.message;

  return (
    <HelpField
      id={ID}
      label={lightningCopy.label}
      help={lightningCopy.help}
      helpLabel="What address should I use?"
      error={error}
    >
      <Input
        id={ID}
        type="email"
        inputMode="email"
        autoComplete="off"
        spellCheck={false}
        placeholder={lightningCopy.placeholder}
        aria-invalid={!!error}
        aria-describedby={error ? fieldErrorId(ID) : undefined}
        className={cn(bareInputClass, "font-mono text-[15px] md:text-[15px]")}
        {...register("lightningAddress")}
      />
    </HelpField>
  );
}
