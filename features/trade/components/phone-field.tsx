"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { bareInputClass, fieldErrorId, HelpField } from "@/components/shared/help-field";
import { Input } from "@/components/ui/input";
import type { OrderFormValues } from "../order-form.schema";
import { networkCopy, sideCopy } from "../trade.content";

const ID = "phone";

export function PhoneField() {
  const { register, control, formState } = useFormContext<OrderFormValues>();
  const [side, network] = useWatch({ control, name: ["side", "network"] });
  const copy = sideCopy[side];
  const error = formState.errors.phone?.message;

  return (
    <HelpField
      id={ID}
      label={copy.phoneLabel(networkCopy[network].short)}
      help={copy.phoneHelp}
      helpLabel="About this number"
      error={error}
    >
      <Input
        id={ID}
        type="tel"
        autoComplete="tel-national"
        placeholder="07XX XXX XXX"
        aria-invalid={!!error}
        aria-describedby={error ? fieldErrorId(ID) : undefined}
        className={bareInputClass}
        {...register("phone")}
      />
    </HelpField>
  );
}
