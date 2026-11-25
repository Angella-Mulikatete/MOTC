"use client";

import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { cn } from "@/lib/utils";

interface CopyButtonProps {
  value: string;
  label: string;
  className?: string;
  /** Show the label next to the icon instead of only as an aria-label. */
  showLabel?: boolean;
}

export function CopyButton({ value, label, className, showLabel }: CopyButtonProps) {
  const { copied, copy } = useCopyToClipboard();
  const Icon = copied ? Check : Copy;

  return (
    <Button
      type="button"
      variant="outline"
      size={showLabel ? "default" : "icon"}
      onClick={() => copy(value)}
      aria-label={showLabel ? undefined : label}
      className={cn("border-input bg-transparent dark:bg-transparent", className)}
    >
      <Icon aria-hidden="true" className={cn(copied && "text-success-fg")} />
      {showLabel && (copied ? "Copied" : label)}
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </Button>
  );
}
