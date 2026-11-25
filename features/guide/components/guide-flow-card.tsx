import { Surface } from "@/components/shared/page";
import type { Side } from "@/core/trade/types";
import { cn } from "@/lib/utils";
import type { GuideStep } from "../guide.content";

const tone: Record<Side, string> = { buy: "bg-buy-bg text-buy-fg", sell: "bg-sell-bg text-sell-fg" };

interface GuideFlowCardProps {
  side: Side;
  title: string;
  badge: string;
  steps: GuideStep[];
}

export function GuideFlowCard({ side, title, badge, steps }: GuideFlowCardProps) {
  return (
    <Surface aria-label={title} className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-heading text-2xl font-bold">{title}</h2>
        <span className={cn("rounded-full px-3 py-1.5 text-[13px] font-semibold", tone[side])}>{badge}</span>
      </div>
      <ol className="flex flex-col gap-[22px]">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-4">
            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px] font-mono font-semibold", tone[side])}>
              {i + 1}
            </span>
            <div>
              <div className="mb-1 font-semibold">{step.title}</div>
              <div className="leading-relaxed text-muted-foreground">{step.text}</div>
            </div>
          </li>
        ))}
      </ol>
    </Surface>
  );
}
