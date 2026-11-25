import type { ReactNode } from "react";
import { FieldError, fieldErrorId } from "@/components/shared/help-field";
import { Label } from "@/components/ui/label";

export const fieldInputClass =
  "h-auto rounded-xl border-input bg-background px-4 py-3.5 text-base text-strong md:text-base dark:bg-background";

interface TextFieldProps {
  id: string;
  label: ReactNode;
  error?: string;
  children: ReactNode;
}

/** Label + control + error, with ids wired for aria-describedby via fieldErrorId(id). */
export function TextField({ id, label, error, children }: TextFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-sm font-medium text-fg-3">
        {label}
      </Label>
      {children}
      <FieldError id={fieldErrorId(id)} message={error} />
    </div>
  );
}
