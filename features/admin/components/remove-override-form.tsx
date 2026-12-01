"use client";

import { useActionState } from "react";
import { removeOverrideAction, type ActionState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormMessage } from "./form-message";

/** Remove one per-number override (the number goes back to the global limits). */
export function RemoveOverrideForm({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(removeOverrideAction, {});

  return (
    <form action={action} className="flex flex-col gap-1.5">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <Input name="reason" required minLength={5} aria-label={`Reason to remove the override for ${label}`} placeholder="Reason to remove" className="h-9 min-w-0 flex-1 rounded-xl border-input bg-background text-sm dark:bg-background" />
        <Button type="submit" size="sm" variant="outline" disabled={pending} className="h-9 rounded-xl border-input bg-transparent dark:bg-transparent">
          Remove
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
