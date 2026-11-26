"use client";

import { useActionState } from "react";
import { globalLimitsAction, type ActionState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SideLimits } from "@/core/limits";
import { AmountInput } from "./amount-input";
import { FormMessage } from "./form-message";
import { LIMIT_LABEL } from "./ops-labels";

const FIELDS = ["minUgx", "maxUgx", "dailyMaxUgx", "monthlyMaxUgx", "hourlyPayoutMaxUgx"] as const;

/** Edit one side's global limits (operators). Every save needs a reason. */
export function GlobalLimitsForm({ side, limits }: { side: "buy" | "sell"; limits: SideLimits }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(globalLimitsAction, {});

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="side" value={side} />
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <AmountInput key={f} id={`${side}-${f}`} name={f} label={`${LIMIT_LABEL[f]} (UGX)`} defaultValue={limits[f]} required />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          name="reason"
          required
          minLength={5}
          aria-label={`Reason for changing ${side} limits`}
          placeholder="Why? e.g. Raising limits after the beta"
          className="h-10 min-w-0 flex-1 rounded-xl border-input bg-background dark:bg-background"
        />
        <Button type="submit" disabled={pending} className="rounded-xl bg-brand font-bold text-brand-foreground hover:bg-brand/90">
          Save {side} limits
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
