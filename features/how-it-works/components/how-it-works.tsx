"use client";

import { useState, type ReactNode } from "react";
import { SegmentedControl } from "@/components/shared/segmented-control";
import type { Side } from "@/core/trade/types";
import { useStepper } from "@/hooks/use-stepper";
import { howSteps, howTabs } from "../how-it-works.content";
import { StepDetail } from "./step-detail";
import { StepPath } from "./step-path";

/** Interactive buy/sell walkthrough. `intro` is server-rendered heading content. */
export function HowItWorks({ intro }: { intro: ReactNode }) {
  const [side, setSide] = useState<Side>("buy");
  const steps = howSteps[side];
  const stepper = useStepper(steps.length);
  const tab = howTabs.find((t) => t.value === side)!;

  const changeSide = (next: Side) => {
    setSide(next);
    stepper.reset();
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-6">
        {intro}
        <SegmentedControl aria-label="Order direction" value={side} onValueChange={changeSide} options={howTabs} />
      </div>
      <div className="flex flex-wrap items-start gap-10">
        <div className="min-w-0 flex-[999_1_720px] overflow-x-auto p-1 pb-3">
          <StepPath steps={steps} activeIndex={stepper.index} onSelect={stepper.goTo} label={tab.listLabel} />
        </div>
        <StepDetail
          step={steps[stepper.index]}
          number={stepper.index + 1}
          total={steps.length}
          isFirst={stepper.isFirst}
          isLast={stepper.isLast}
          onPrev={stepper.prev}
          onNext={stepper.next}
        />
      </div>
    </>
  );
}
