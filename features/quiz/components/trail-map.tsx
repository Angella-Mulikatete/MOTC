import { Trophy } from "lucide-react";
import type { CSSProperties } from "react";
import { currentLesson, lessonStatus, maxLessonXp, type QuizProgress } from "@/core/quiz";
import { cn } from "@/lib/utils";
import { lessons } from "../quiz.content";
import { LessonCard } from "./lesson-card";

// Desktop trail geometry (px on a 760×1470 canvas), from the design. Phones get a plain list.
const CARD_X = [0, 460];
const STOP_X = [150, 610];
const ROW = 250;
const cardTop = (i: number) => 40 + i * ROW;
const stopY = (i: number) => cardTop(i) + 210;
const TRAIL_PATH = "M150 0 V250 V280 H610 V500 V530 H150 V750 V780 H610 V1000 V1030 H150 V1250 V1280 H380 V1320";

const at = (x: number, y: number) => ({ "--x": `${x}px`, "--y": `${y}px` }) as CSSProperties;

interface TrailMapProps {
  progress: QuizProgress;
  finished: boolean;
  onOpen: (lesson: number) => void;
}

export function TrailMap({ progress, finished, onOpen }: TrailMapProps) {
  const current = currentLesson(progress);

  return (
    <div className="relative flex w-full max-w-md flex-col gap-6 md:h-[1470px] md:w-[760px] md:max-w-none md:shrink-0 md:gap-0">
      <svg aria-hidden="true" viewBox="0 0 760 1470" className="absolute inset-0 hidden size-full md:block">
        <path d={TRAIL_PATH} fill="none" strokeWidth="2.5" strokeDasharray="7 8" strokeLinecap="round" className="stroke-muted-foreground opacity-55" />
      </svg>

      {lessons.map((_, i) => (
        <div
          key={i}
          aria-hidden="true"
          style={at(STOP_X[i % 2] - 60, stopY(i) - 11)}
          className={cn(
            "absolute top-(--y) left-(--x) hidden h-[22px] w-[120px] rounded-full md:block",
            i === current ? "bg-brand shadow-[0_0_0_8px_var(--glow)]" : progress.bestStars[i] !== null ? "bg-live" : "bg-border",
          )}
        />
      ))}

      {current >= 0 && <YouAreHere index={current} />}

      <ol aria-label="Lessons" className="contents">
        {lessons.map((lesson, i) => {
          const status = lessonStatus(progress, i);
          return (
            <li key={lesson.title} style={at(CARD_X[i % 2], cardTop(i))} className="relative z-20 md:absolute md:top-(--y) md:left-(--x) md:h-[186px] md:w-[300px]">
              <LessonCard
                title={lesson.title}
                status={status}
                stars={progress.bestStars[i]}
                meta={status === "locked" ? "Finish the lesson before to unlock" : `${lesson.questions.length} questions · up to ${maxLessonXp(lesson.questions.length)} XP`}
                onOpen={() => onOpen(i)}
              />
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-[158px] left-[139px] hidden size-[22px] rotate-45 border-r-[1.5px] border-b-[1.5px] bg-card md:block",
                  status === "current" ? "border-brand" : "border-border",
                )}
              />
            </li>
          );
        })}
      </ol>

      <div className="flex flex-col items-center gap-2 pt-2 text-center md:absolute md:top-[1340px] md:left-[230px] md:w-[300px] md:pt-0">
        <span
          className={cn(
            "flex size-16 items-center justify-center rounded-full",
            finished ? "bg-brand text-brand-foreground shadow-[0_0_0_8px_var(--glow)]" : "border-2 border-dashed border-input bg-card text-muted-foreground",
          )}
        >
          <Trophy aria-hidden="true" className="size-[30px]" />
        </span>
        <span className="font-heading text-xl font-bold">Summit: Satoshi Scholar</span>
        <span className="text-sm text-muted-foreground">Complete all five lessons</span>
      </div>
    </div>
  );
}

function YouAreHere({ index }: { index: number }) {
  const left = index % 2 === 0;
  const cx = STOP_X[index % 2];
  return (
    <div
      aria-hidden="true"
      style={at(left ? cx + 70 : cx - 200, stopY(index) - 40)}
      className={cn("absolute top-(--y) left-(--x) z-30 hidden items-center gap-2 motion-safe:animate-bob md:flex", !left && "flex-row-reverse")}
    >
      <span className="flex size-[52px] items-center justify-center rounded-full border-[3px] border-card bg-brand font-heading text-2xl font-bold text-brand-foreground shadow-[0_10px_24px_rgba(0,0,0,0.25)]">
        ₿
      </span>
      <span className="rounded-full bg-strong px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-background">You are here</span>
    </div>
  );
}
