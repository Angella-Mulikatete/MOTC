"use client";

import { useActionState } from "react";
import { orderAction, type ActionState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Operator actions for an order in review. Every action needs a written reason (audited). */
export function OrderActionsForm({ orderRef, side }: { orderRef: string; side: "buy" | "sell" }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(orderAction, {});

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="ref" value={orderRef} />
      <Label htmlFor="reason" className="text-sm font-medium text-fg-3">
        Reason (saved to the audit trail)
      </Label>
      <Textarea
        id="reason"
        name="reason"
        rows={3}
        required
        minLength={5}
        placeholder="e.g. Customer confirmed the correct number; retrying the payout."
        className="rounded-xl border-input bg-background text-base md:text-base dark:bg-background"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="action" value="retry" disabled={pending} className="rounded-xl bg-brand font-bold text-brand-foreground hover:bg-brand/90">
          Retry {side === "buy" ? "Lightning" : "mobile money"} payout
        </Button>
        <Button type="submit" name="action" value="refund" disabled={pending} variant="outline" className="rounded-xl border-input bg-transparent dark:bg-transparent">
          Mark refunded
        </Button>
        <Button type="submit" name="action" value="fail" disabled={pending} variant="outline" className="rounded-xl border-danger-line bg-danger-bg text-destructive hover:bg-danger-bg dark:bg-danger-bg">
          Mark failed
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.done && (
        <p role="status" className="text-sm text-success-fg">
          {state.done}
        </p>
      )}
    </form>
  );
}
