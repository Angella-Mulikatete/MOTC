"use client";

import { useActionState } from "react";
import { resolveFindingAction, type ActionState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Close one reconciliation finding with a written resolution (audited). */
export function ResolveFindingForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(resolveFindingAction, {});

  return (
    <form action={action} className="flex flex-col gap-1.5">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        <Input
          name="reason"
          required
          minLength={5}
          aria-label="How was this resolved?"
          placeholder="How was it resolved? e.g. Refunded by MTN"
          className="h-9 min-w-0 flex-1 rounded-xl border-input bg-background text-sm dark:bg-background"
        />
        <Button type="submit" size="sm" disabled={pending} className="h-9 rounded-xl bg-brand font-bold text-brand-foreground hover:bg-brand/90">
          Resolve
        </Button>
      </div>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
