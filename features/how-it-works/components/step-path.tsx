import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { HowStep } from "../how-it-works.content";

/** Horizontal offset (×170px) per step, drawing the winding trail on wide screens. */
const TRAIL_OFFSETS = [0, 1, 2, 1, 0];
const TRAIL_PATH =
  "M24 24 C24 88 194 88 194 152 C194 216 364 216 364 280 C364 344 194 344 194 408 C194 472 24 472 24 536";

interface StepPathProps {
  steps: HowStep[];
  activeIndex: number;
  onSelect: (index: number) => void;
  label: string;
}

export function StepPath({ steps, activeIndex, onSelect, label }: StepPathProps) {
  return (
    <ol aria-label={label} className="relative m-0 flex list-none flex-col gap-4 p-0 md:h-[616px] md:w-[760px] md:gap-6">
      <svg
        aria-hidden="true"
        viewBox="0 0 760 616"
        className="absolute inset-0 hidden size-full overflow-visible md:block"
      >
        <path d={TRAIL_PATH} fill="none" strokeWidth="2" strokeDasharray="6 7" strokeLinecap="round" className="stroke-brand-text opacity-45" />
      </svg>
      {steps.map((step, i) => (
        <li
          key={step.title}
          style={{ "--offset": `${(TRAIL_OFFSETS[i] ?? 0) * 170}px` } as CSSProperties}
          className="relative z-10 md:ml-(--offset) md:h-[104px]"
        >
          <StepButton step={step} number={i + 1} state={stateOf(i, activeIndex)} onClick={() => onSelect(i)} />
        </li>
      ))}
    </ol>
  );
}

type StepState = "active" | "done" | "todo";
const stateOf = (i: number, active: number): StepState => (i === active ? "active" : i < active ? "done" : "todo");

const circleStyles: Record<StepState, string> = {
  active: "border-brand bg-brand text-brand-foreground shadow-[0_0_0_6px_var(--glow)]",
  done: "border-brand-text bg-warning-bg text-brand-text",
  todo: "border-input bg-card text-brand-text",
};

interface StepButtonProps {
  step: HowStep;
  number: number;
  state: StepState;
  onClick: () => void;
}

function StepButton({ step, number, state, onClick }: StepButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={state === "active" ? "step" : undefined}
      className="flex w-full items-start gap-4 text-left"
    >
      <span
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-full border-2 font-mono text-sm font-bold transition-all",
          circleStyles[state],
        )}
      >
        {String(number).padStart(2, "0")}
      </span>
      <span
        className={cn(
          "block flex-1 rounded-2xl border-[1.5px] bg-card px-5 py-[18px] transition-all md:h-[104px] md:w-[340px] md:flex-none",
          state === "active" ? "border-brand shadow-[0_16px_40px_rgba(0,0,0,0.18)]" : "border-border",
        )}
      >
        <span className="mb-1.5 block font-heading text-lg font-bold">{step.title}</span>
        <span className="block text-[15px] leading-normal text-muted-foreground">{step.summary}</span>
      </span>
    </button>
  );
}
