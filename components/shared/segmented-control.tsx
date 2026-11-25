"use client";

import { cva, type VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

const rootVariants = cva("", {
  variants: {
    variant: {
      tabs: "grid w-full grid-cols-2 gap-1.5 rounded-none bg-background p-1.5",
      pill: "gap-1 rounded-full border border-border bg-card p-[5px]",
      compact: "gap-1 rounded-xl border border-input bg-background p-1",
      cards: "grid w-full grid-cols-2 gap-2.5",
      chips: "flex-wrap gap-2",
      options: "gap-1 rounded-xl border border-border bg-background p-1",
    },
  },
  defaultVariants: { variant: "pill" },
});

const itemVariants = cva("h-auto hover:bg-transparent", {
  variants: {
    variant: {
      tabs: "min-h-12 rounded-[14px] text-[15px] font-semibold text-muted-foreground hover:text-strong data-[state=on]:bg-tab-active data-[state=on]:text-strong",
      pill: "min-h-11 rounded-full px-5 text-[15px] font-semibold text-fg-4 hover:text-strong data-[state=on]:bg-brand data-[state=on]:text-brand-foreground",
      compact: "min-h-11 rounded-[9px] px-3 text-[13px] font-bold text-muted-foreground hover:text-strong data-[state=on]:bg-tab-active data-[state=on]:text-strong",
      options: "min-h-10 rounded-[9px] px-4 text-sm font-semibold text-fg-4 hover:text-strong data-[state=on]:bg-brand data-[state=on]:text-brand-foreground",
      chips: "min-h-11 rounded-full border border-input px-[18px] text-sm font-semibold text-fg-3 hover:text-strong data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background",
      cards: "min-h-[50px] gap-2.5 rounded-xl border-[1.5px] border-input bg-background text-[15px] font-semibold text-fg-3 hover:bg-background hover:text-strong data-[state=on]:border-brand data-[state=on]:bg-warning-bg data-[state=on]:text-strong",
    },
  },
  defaultVariants: { variant: "pill" },
});

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
}

interface SegmentedControlProps<T extends string> extends VariantProps<typeof rootVariants> {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly SegmentOption<T>[];
  "aria-label": string;
  className?: string;
}

/** Single-select, always-one-selected control (radix ToggleGroup under the hood). */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  variant,
  className,
  "aria-label": ariaLabel,
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      // Radix emits "" when the active item is clicked again; keep one selected.
      onValueChange={(next) => next && onValueChange(next as T)}
      aria-label={ariaLabel}
      className={cn(rootVariants({ variant }), className)}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} className={itemVariants({ variant })}>
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
