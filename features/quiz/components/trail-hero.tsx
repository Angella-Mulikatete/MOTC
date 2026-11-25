import { Eyebrow } from "@/components/shared/eyebrow";
import { formatNumber } from "@/lib/format";
import type { QuizController } from "../hooks/use-quiz";
import { lessons } from "../quiz.content";

const triangle = { clipPath: "polygon(50% 0, 100% 100%, 0 100%)" };

/** Mountain backdrop with total XP and progress chips. */
export function TrailHero({ summary }: { summary: QuizController["summary"] }) {
  const chip = "rounded-full border px-3.5 py-[9px] text-sm font-semibold";
  return (
    <section className="relative overflow-hidden border-b border-line bg-subtle px-4 pt-14 pb-[150px] text-center md:px-8">
      <div aria-hidden="true" className="absolute bottom-0 left-[6%] h-[170px] w-[360px] bg-line" style={triangle} />
      <div aria-hidden="true" className="absolute bottom-0 left-[30%] h-[230px] w-[460px] bg-border" style={triangle} />
      <div aria-hidden="true" className="absolute right-[8%] bottom-0 h-[190px] w-[380px] bg-line" style={triangle} />
      <div className="relative z-10 flex flex-col items-center gap-2.5">
        <Eyebrow>The Bitcoin trail</Eyebrow>
        <span className="text-base text-fg-4">You’ve earned</span>
        <span className="font-heading text-[clamp(3rem,6vw,4.5rem)] leading-none font-bold tracking-[-0.03em]">
          {formatNumber(summary.xp)} XP
        </span>
        <div className="mt-2 flex flex-wrap justify-center gap-2.5">
          <span className={`${chip} border-border bg-card`}>
            {summary.lessonsDone}/{lessons.length} lessons
          </span>
          <span className={`${chip} border-border bg-card`}>
            {summary.stars}/{lessons.length * 3} stars
          </span>
          <span className={`${chip} border-warning-line bg-warning-bg font-bold text-brand-text`}>{summary.level}</span>
        </div>
      </div>
    </section>
  );
}
