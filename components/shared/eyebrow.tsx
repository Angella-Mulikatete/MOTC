import { cn } from "@/lib/utils";

/** Small uppercase label above a section heading. */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("text-[13px] font-bold tracking-[0.1em] text-brand-text uppercase", className)}>
      {children}
    </span>
  );
}
