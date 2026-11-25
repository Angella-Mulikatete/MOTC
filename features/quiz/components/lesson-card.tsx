import type { LessonStatus } from "@/core/quiz";
import { cn } from "@/lib/utils";

interface LessonCardProps {
  title: string;
  status: LessonStatus;
  stars: number | null;
  meta: string;
  onOpen: () => void;
}

const chip: Record<LessonStatus, string> = {
  done: "bg-success-bg text-success-fg",
  current: "bg-brand text-brand-foreground",
  locked: "bg-muted text-muted-foreground",
};

export function LessonCard({ title, status, stars, meta, onOpen }: LessonCardProps) {
  const locked = status === "locked";
  const label = status === "done" ? `${stars}/3 stars` : status === "current" ? "Start" : "Locked";

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={locked}
      aria-label={`${title}, ${locked ? "locked" : status === "done" ? "completed" : "start lesson"}`}
      className={cn(
        "relative z-10 flex w-full flex-col overflow-hidden rounded-[18px] border-[1.5px] bg-card text-left transition-transform md:h-[170px] md:w-[300px]",
        status === "current" ? "border-brand shadow-[0_18px_44px_rgba(0,0,0,0.22)]" : "border-border",
        // Dim the contents, not the card, so the trail line doesn't show through.
        locked ? "cursor-not-allowed [&>span]:opacity-50" : "hover:-translate-y-0.5",
      )}
    >
      <span className={cn("block h-1.5 shrink-0", status === "done" ? "bg-live" : status === "current" ? "bg-brand" : "bg-border")} />
      <span className="flex flex-col gap-3 px-5 py-[18px]">
        <span className="flex items-center justify-between">
          <span
            aria-hidden="true"
            className={cn(
              "flex size-[46px] items-center justify-center rounded-full font-heading text-[22px] font-bold",
              locked ? "bg-muted text-muted-foreground" : "bg-brand text-brand-foreground shadow-[inset_0_-4px_0_rgba(0,0,0,0.15)]",
            )}
          >
            ₿
          </span>
          <span className={cn("rounded-full px-2.5 py-[5px] text-xs font-bold", chip[status])}>{label}</span>
        </span>
        <span className="font-heading text-xl leading-tight font-bold">{title}</span>
        <span className="text-sm text-muted-foreground">{meta}</span>
      </span>
    </button>
  );
}
