import { CopyButton } from "@/components/shared/copy-button";
import { Eyebrow } from "@/components/shared/eyebrow";
import type { PublicOrder } from "../order.contract";
import { sideLabel, stageHeadline } from "../order.content";

export function OrderHeader({ order }: { order: PublicOrder }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div className="flex flex-col gap-3">
        <Eyebrow>{sideLabel[order.side]}</Eyebrow>
        <h1 className="font-heading text-[clamp(2rem,4vw,3rem)] leading-[1.05] font-bold tracking-[-0.02em]">
          {stageHeadline[order.side][order.stage]}
        </h1>
      </div>
      <div className="flex items-center gap-2 rounded-full border border-line bg-pill py-1.5 pr-1.5 pl-4">
        <span className="text-[13px] text-muted-foreground">Reference</span>
        <span className="font-mono text-sm font-semibold">{order.ref}</span>
        <CopyButton value={order.ref} label="Copy order reference" className="size-9 rounded-full" />
      </div>
    </div>
  );
}
