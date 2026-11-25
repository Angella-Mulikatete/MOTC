import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Warning-toned note (safety reminders, irreversible actions). */
export function Callout({ icon: Icon, children, className }: { icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-4 rounded-[20px] border border-warning-line bg-warning-bg px-7 py-6", className)}>
      {Icon && <Icon aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-brand-text" />}
      <p className="leading-relaxed text-warning-fg">{children}</p>
    </div>
  );
}
