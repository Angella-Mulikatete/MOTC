import type { CSSProperties } from "react";
import { Eyebrow } from "@/components/shared/eyebrow";
import { HowItWorks } from "@/features/how-it-works/components/how-it-works";

const dotMask = {
  "--dot-mask": "linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent)",
} as CSSProperties;

export function HowItWorksSection() {
  return (
    <section id="how" style={dotMask} className="dot-grid scroll-mt-4 border-b border-line bg-how">
      <div className="relative z-10 mx-auto flex max-w-[1240px] flex-col gap-11 px-4 py-16 md:px-8 md:py-[104px]">
        <HowItWorks
          intro={
            <div className="flex max-w-xl flex-col gap-3.5">
              <Eyebrow>How it works</Eyebrow>
              <h2 className="font-heading text-[clamp(2.2rem,4vw,3.25rem)] leading-[1.05] font-bold tracking-[-0.02em]">
                Five steps from amount to settled.
              </h2>
              <p className="text-lg leading-relaxed text-fg-4">Every order takes the same road. Tap a step to explore it.</p>
            </div>
          }
        />
      </div>
    </section>
  );
}
