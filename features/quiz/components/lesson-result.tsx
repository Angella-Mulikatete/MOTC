import { Star } from "lucide-react";
import type { Lesson, Session } from "@/core/quiz";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

interface LessonResultProps {
  lesson: Lesson;
  lessonNumber: number;
  session: Session;
  totalXp: number;
  trailFinished: boolean;
  onRetry: () => void;
  onContinue: () => void;
}

const resultLine = (correct: number, total: number) =>
  correct === total
    ? "Perfect run! Every answer right."
    : correct >= 1
      ? "Lesson unlocked the next stop. Retry any time for 3 stars."
      : "Keep going – the next stop is unlocked. Retry to earn stars.";

export function LessonResult({ lesson, lessonNumber, session, totalXp, trailFinished, onRetry, onContinue }: LessonResultProps) {
  const total = lesson.questions.length;
  const stats = [
    { value: `${session.correct}/${total}`, label: "correct" },
    { value: `+${session.xp}`, label: "XP this run" },
    { value: formatNumber(totalXp), label: "total XP" },
  ];

  return (
    <div className="mx-auto w-full max-w-[920px] px-4 pt-14 pb-24 md:px-8 md:pb-[88px]">
      <section aria-live="polite" className="flex flex-col items-center gap-4 rounded-3xl border border-border bg-card px-6 py-11 text-center sm:px-8">
        <span className="text-[13px] font-bold tracking-[0.08em] text-muted-foreground uppercase">Lesson {lessonNumber} complete</span>
        <h1 className="font-heading text-[clamp(2rem,4vw,2.75rem)] font-bold tracking-[-0.02em]">{lesson.title}</h1>
        <div role="img" aria-label={`${session.correct} of ${total} stars`} className="my-1.5 flex gap-2.5">
          {Array.from({ length: total }, (_, i) => (
            <Star key={i} aria-hidden="true" className={cn("size-11 text-brand", i < session.correct ? "fill-brand" : "fill-none")} />
          ))}
        </div>
        <p className="text-[17px] text-fg-4">{resultLine(session.correct, total)}</p>
        <dl className="grid w-full max-w-[560px] grid-cols-3 gap-3">
          {stats.map(({ value, label }) => (
            <div key={label} className="flex flex-col-reverse rounded-2xl border border-line bg-background p-4">
              <dt className="text-[13px] text-muted-foreground">{label}</dt>
              <dd className="font-mono text-[26px] font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Button variant="outline" onClick={onRetry} className="h-[52px] rounded-full border-input bg-transparent px-6 text-base font-semibold dark:bg-transparent">
            Retry lesson
          </Button>
          <Button onClick={onContinue} className="h-[52px] rounded-full bg-brand px-7 text-base font-bold text-brand-foreground hover:bg-brand/90">
            {trailFinished ? "Back to the summit" : "Continue the trail"}
          </Button>
        </div>
      </section>
    </div>
  );
}
