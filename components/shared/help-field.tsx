"use client";

import { CircleHelp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Classes for an <Input> sitting borderless inside a HelpField frame. */
export const bareInputClass =
  "h-auto min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 py-3.5 text-base text-strong shadow-none focus-visible:ring-0 md:text-base dark:bg-transparent";

export const fieldErrorId = (id: string) => `${id}-error`;

interface HelpFieldProps {
  id: string;
  label: string;
  help: string;
  helpLabel: string;
  error?: string;
  children: ReactNode;
}

/** Labelled input frame with a toggleable help note and an error slot. */
export function HelpField({ id, label, help, helpLabel, error, children }: HelpFieldProps) {
  const [showHelp, setShowHelp] = useState(false);
  const helpId = `${id}-help`;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-sm font-medium text-fg-4">
        {label}
      </Label>
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border border-input bg-background pr-1.5 pl-4 transition-colors focus-within:border-ring",
          error && "border-destructive",
        )}
      >
        {children}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={helpLabel}
          aria-expanded={showHelp}
          aria-controls={helpId}
          onClick={() => setShowHelp((open) => !open)}
          className="size-10 text-muted-foreground"
        >
          <CircleHelp className="size-5" />
        </Button>
      </div>
      <p id={helpId} hidden={!showHelp} className="text-[13px] leading-normal text-muted-foreground">
        {help}
      </p>
      <FieldError id={fieldErrorId(id)} message={error} />
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-[13px] text-destructive">
      {message}
    </p>
  );
}
