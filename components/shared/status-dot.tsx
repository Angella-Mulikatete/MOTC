import { cn } from "@/lib/utils";

const tones = {
  live: "bg-live",
  mtn: "bg-mtn",
  airtel: "bg-airtel",
} as const;

export function StatusDot({ tone, className }: { tone: keyof typeof tones; className?: string }) {
  return <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", tones[tone], className)} />;
}
