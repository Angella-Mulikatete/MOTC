import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  brand: "bg-buy-bg text-buy-fg",
  success: "bg-success-bg text-success-fg",
  danger: "bg-danger-bg text-destructive",
  muted: "bg-muted text-muted-foreground",
} as const;

interface PanelFrameProps {
  icon: LucideIcon;
  tone?: keyof typeof tones;
  title: string;
  children: ReactNode;
  iconClassName?: string;
}

/** Shared shell for every order action panel. */
export function PanelFrame({ icon: Icon, tone = "brand", title, children, iconClassName }: PanelFrameProps) {
  return (
    <section aria-live="polite" className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex items-center gap-4">
        <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", tones[tone])}>
          <Icon aria-hidden="true" className={cn("size-6", iconClassName)} />
        </span>
        <h2 className="font-heading text-[22px] font-bold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function SafetyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[14px] border border-warning-line bg-warning-bg px-4 py-3.5 text-sm leading-normal text-warning-fg">
      {children}
    </p>
  );
}
