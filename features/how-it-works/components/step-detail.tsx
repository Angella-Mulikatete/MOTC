import { Lightbulb } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { HowStep } from "../how-it-works.content";

interface StepDetailProps {
  step: HowStep;
  number: number;
  total: number;
  isFirst: boolean;
  isLast: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export function StepDetail({ step, number, total, isFirst, isLast, onPrev, onNext }: StepDetailProps) {
  return (
    <aside
      aria-live="polite"
      className="flex flex-1 basis-[340px] flex-col gap-[18px] rounded-3xl border border-border bg-card p-6 shadow-[0_20px_50px_rgba(0,0,0,0.12)] sm:p-8"
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-bold tracking-[0.08em] text-muted-foreground uppercase">
          Step {number} of {total}
        </span>
        <span aria-hidden="true" className="font-mono text-[40px] font-semibold text-border">
          {String(number).padStart(2, "0")}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-300"
          style={{ width: `${(number / total) * 100}%` }}
        />
      </div>
      <h3 className="font-heading text-[28px] tracking-[-0.01em]">{step.title}</h3>
      <p className="text-base leading-relaxed text-fg-4">{step.detail}</p>
      <div className="flex items-start gap-3 rounded-[14px] border border-warning-line bg-warning-bg px-4 py-3.5">
        <Lightbulb aria-hidden="true" className="mt-px size-5 shrink-0 text-brand-text" />
        <span className="text-sm leading-normal text-warning-fg">{step.tip}</span>
      </div>
      <div className="mt-1 flex gap-2.5">
        <Button
          variant="outline"
          onClick={onPrev}
          disabled={isFirst}
          className="h-12 rounded-full border-input bg-transparent px-[22px] text-[15px] font-semibold dark:bg-transparent"
        >
          Back
        </Button>
        {isLast ? (
          <Button asChild className="h-12 flex-1 rounded-full bg-brand text-[15px] font-bold text-brand-foreground hover:bg-brand/90">
            <Link href="#trade">Start an order</Link>
          </Button>
        ) : (
          <Button onClick={onNext} className="h-12 flex-1 rounded-full bg-strong text-[15px] font-bold text-background hover:bg-strong/90">
            Next step
          </Button>
        )}
      </div>
    </aside>
  );
}
