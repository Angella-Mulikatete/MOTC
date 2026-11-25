"use client";

import { CircleCheck, Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { fieldErrorId } from "@/components/shared/help-field";
import { Surface } from "@/components/shared/page";
import { fieldInputClass, TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useSupportForm } from "../hooks/use-support-form";

export function SupportForm() {
  // Pre-filled when arriving from an order that needs attention (/support?ref=MOTC-…).
  const { form, send, onSubmit } = useSupportForm(useSearchParams().get("ref") ?? "");
  const { register, formState } = form;
  const { errors } = formState;
  const describe = (id: string, error?: unknown) => ({ "aria-invalid": !!error, "aria-describedby": error ? fieldErrorId(id) : undefined });

  if (send.isSuccess) {
    return (
      <Surface aria-live="polite" className="flex flex-col items-start gap-4">
        <CircleCheck aria-hidden="true" className="size-8 text-success-fg" />
        <h2 className="font-heading text-[22px] font-bold">Message sent</h2>
        <p className="leading-relaxed text-fg-4">
          Thanks, {form.getValues("name")}. The desk will look into it. Keep your order reference handy in case we need it.
        </p>
        <Button variant="outline" onClick={() => { form.reset({ ...form.getValues(), message: "" }); send.reset(); }} className="h-11 rounded-xl border-input bg-transparent dark:bg-transparent">
          Send another message
        </Button>
      </Surface>
    );
  }

  return (
    <Surface aria-labelledby="contact-title">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <h2 id="contact-title" className="font-heading text-[22px] font-bold">
          Contact the desk
        </h2>
        <TextField id="name" label="Your name" error={errors.name?.message}>
          <Input id="name" autoComplete="name" className={fieldInputClass} {...describe("name", errors.name)} {...register("name")} />
        </TextField>
        <TextField
          id="orderRef"
          label={
            <>
              Order reference <span className="font-normal text-muted-2">(optional)</span>
            </>
          }
          error={errors.orderRef?.message}
        >
          <Input id="orderRef" placeholder="e.g. found in Transactions" autoComplete="off" spellCheck={false} className={cn(fieldInputClass, "font-mono")} {...describe("orderRef", errors.orderRef)} {...register("orderRef")} />
        </TextField>
        <TextField id="message" label="Message" error={errors.message?.message}>
          <Textarea id="message" rows={6} placeholder="Tell us what happened and the mobile money number you used." className={cn(fieldInputClass, "resize-y leading-normal")} {...describe("message", errors.message)} {...register("message")} />
        </TextField>
        {send.error && (
          <p role="alert" className="rounded-xl border border-danger-line bg-danger-bg px-4 py-3 text-sm text-destructive">
            {send.error.message}
          </p>
        )}
        <Button type="submit" disabled={send.isPending} className="h-[52px] rounded-xl bg-brand text-base font-bold text-brand-foreground hover:bg-brand/90">
          {send.isPending && <Loader2 aria-hidden="true" className="animate-spin" />} Send message
        </Button>
      </form>
    </Surface>
  );
}
