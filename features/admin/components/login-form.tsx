"use client";

import { useActionState } from "react";
import { signIn, type ActionState } from "@/app/admin/actions";
import { fieldInputClass, TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(signIn, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField id="email" label="Email">
        <Input id="email" name="email" type="email" autoComplete="username" required className={fieldInputClass} />
      </TextField>
      <TextField id="password" label="Password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required className={fieldInputClass} />
      </TextField>
      <TextField id="code" label="Authenticator code">
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
          className={`${fieldInputClass} font-mono tracking-[0.3em]`}
        />
      </TextField>
      {state.error && (
        <p role="alert" className="rounded-xl border border-danger-line bg-danger-bg px-4 py-3 text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-12 rounded-xl bg-brand font-bold text-brand-foreground hover:bg-brand/90">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
