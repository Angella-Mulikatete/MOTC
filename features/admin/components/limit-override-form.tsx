"use client";

import { useActionState } from "react";
import { limitOverrideAction, type ActionState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TRADE_LIMIT_FIELDS } from "@/core/limits";
import { AmountInput } from "./amount-input";
import { FormMessage } from "./form-message";
import { LIMIT_LABEL } from "./ops-labels";

/** Set custom limits for one phone number. Empty fields inherit the global limit; maximum 0 blocks the number. */
export function LimitOverrideForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(limitOverrideAction, {});

  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="override-phone" className="text-xs font-medium text-fg-3">Phone number</Label>
          <Input id="override-phone" name="phone" required inputMode="tel" placeholder="0772 123 456" className="h-10 rounded-xl border-input bg-background font-mono dark:bg-background" />
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-xs font-medium text-fg-3">Side</legend>
          <div className="flex h-10 items-center gap-4 text-sm">
            {(["buy", "sell"] as const).map((s) => (
              <label key={s} className="flex items-center gap-2 capitalize">
                <input type="radio" name="side" value={s} defaultChecked={s === "buy"} className="accent-brand" />
                {s}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {TRADE_LIMIT_FIELDS.map((f) => (
          <AmountInput key={f} id={`override-${f}`} name={f} label={`${LIMIT_LABEL[f]} (UGX)`} placeholder="Global" />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input name="reason" required minLength={5} aria-label="Reason for this override" placeholder="Why? e.g. Verified OTC trader" className="h-10 min-w-0 flex-1 rounded-xl border-input bg-background dark:bg-background" />
        <Button type="submit" disabled={pending} className="rounded-xl bg-brand font-bold text-brand-foreground hover:bg-brand/90">
          Save override
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
