import type { ActionState } from "@/app/admin/actions";

/** The result line under an ops form. */
export function FormMessage({ state }: { state: ActionState }) {
  if (state.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state.done) return <p role="status" className="text-sm text-success-fg">{state.done}</p>;
  return null;
}
