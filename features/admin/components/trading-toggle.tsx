"use client";

import { useActionState } from "react";
import { tradingAction, type ActionState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface TradingToggleProps {
  side: "buy" | "sell";
  paused: boolean;
  canEdit: boolean;
}

/** Pause or resume one side of trading (circuit breaker), with a required reason. */
export function TradingToggle({ side, paused, canEdit }: TradingToggleProps) {
  const [state, action, pending] = useActionState<ActionState, FormData>(tradingAction, {});
  if (!canEdit) return null;

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="side" value={side} />
      <input type="hidden" name="paused" value={String(!paused)} />
      <div className="flex flex-wrap gap-2">
        <Input
          name="reason"
          required
          minLength={5}
          aria-label={`Reason to ${paused ? "resume" : "pause"} ${side}ing`}
          placeholder={paused ? "Why resume? e.g. Float topped up" : "Why pause? e.g. MoMo float low"}
          className="h-10 min-w-0 flex-1 rounded-xl border-input bg-background dark:bg-background"
        />
        <Button
          type="submit"
          disabled={pending}
          className={paused ? "rounded-xl bg-brand font-bold text-brand-foreground hover:bg-brand/90" : "rounded-xl bg-destructive font-bold text-white hover:bg-destructive/90"}
        >
          {paused ? `Resume ${side}ing` : `Pause ${side}ing`}
        </Button>
      </div>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.done && <p role="status" className="text-sm text-success-fg">{state.done}</p>}
    </form>
  );
}
