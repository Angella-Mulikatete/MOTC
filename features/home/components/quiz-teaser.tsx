import Link from "next/link";
import { Eyebrow } from "@/components/shared/eyebrow";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { quizLevels } from "../home.content";

export function QuizTeaser() {
  return (
    <section aria-labelledby="quiz-teaser" className="mx-auto w-full max-w-[1240px] px-4 py-16 md:px-8 md:py-24">
      <div className="flex flex-wrap items-center gap-10 rounded-[28px] border border-border bg-card p-6 sm:p-11">
        <div className="flex flex-[999_1_420px] flex-col gap-3.5">
          <Eyebrow>Bitcoin quiz</Eyebrow>
          <h2 id="quiz-teaser" className="font-heading text-[clamp(2rem,3.6vw,2.75rem)] leading-[1.08] font-bold tracking-[-0.02em]">
            Think you know Bitcoin? Prove it.
          </h2>
          <p className="max-w-[34rem] text-[17px] leading-relaxed text-fg-4">
            Five short lessons, streak bonuses and a 50/50 lifeline in each. Learn how to stay safe and climb all the way to Satoshi Scholar.
          </p>
          <Button asChild className="mt-1.5 h-13 self-start rounded-full bg-brand px-[26px] text-base font-bold text-brand-foreground hover:bg-brand/90">
            <Link href="/learn">Play the quiz</Link>
          </Button>
        </div>
        <ol aria-label="Quiz levels" className="flex flex-[1_1_300px] flex-col gap-2.5">
          {quizLevels.map(({ name, range, top }) => (
            <li
              key={name}
              className={cn(
                "flex items-center justify-between rounded-[14px] border border-line bg-background px-[18px] py-3.5",
                top && "border-[1.5px] border-brand bg-warning-bg",
              )}
            >
              <span className={top ? "font-bold" : "font-semibold"}>{name}</span>
              <span className={cn("font-mono text-[13px] text-muted-foreground", top && "text-brand-text")}>{range}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
