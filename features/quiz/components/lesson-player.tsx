import { ArrowLeft, Flame, Zap } from "lucide-react";
import { isAnswered, isLastQuestion, type Lesson, type Session } from "@/core/quiz";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OPTION_LETTERS } from "../quiz.content";
import { AnswerOption, type OptionState } from "./answer-option";

interface LessonPlayerProps {
  lesson: Lesson;
  lessonNumber: number;
  session: Session;
  onPick: (option: number) => void;
  onFifty: () => void;
  onNext: () => void;
  onFinish: () => void;
  onExit: () => void;
}

const pill = "flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2.5 font-mono text-[15px] font-bold";

export function LessonPlayer({ lesson, lessonNumber, session, onPick, onFifty, onNext, onFinish, onExit }: LessonPlayerProps) {
  const question = lesson.questions[session.questionIndex];
  const answered = isAnswered(session);
  const last = isLastQuestion(session, lesson);
  const correct = answered && session.picked === question.answer;

  const stateOf = (i: number): OptionState => {
    if (answered && i === question.answer) return "right";
    if (answered && i === session.picked) return "wrong";
    return answered || session.hidden.includes(i) ? "dimmed" : "idle";
  };

  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-[22px] px-4 pt-10 pb-24 md:px-8 md:pb-[88px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" onClick={onExit} className="h-11 rounded-full border-input bg-card pr-3.5 pl-2 font-semibold dark:bg-card">
          <ArrowLeft aria-hidden="true" /> Trail
        </Button>
        <div className="flex flex-wrap gap-2.5">
          <span aria-label={`Streak ${session.streak}`} className={cn(pill, session.streak >= 2 ? "text-brand-text" : "text-muted-foreground")}>
            <Flame aria-hidden="true" className="size-[18px]" />
            {session.streak}
          </span>
          <span aria-label={`${session.xp} XP this lesson`} className={pill}>
            <Zap aria-hidden="true" className="size-[18px] text-brand-text" />+{session.xp} XP
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <span className="text-sm font-semibold text-muted-foreground">
          Lesson {lessonNumber} · {lesson.title} — question {session.questionIndex + 1} of {lesson.questions.length}
        </span>
        <div aria-hidden="true" className="flex gap-1.5">
          {lesson.questions.map((q, i) => (
            <div
              key={q.text}
              className={cn(
                "h-2 flex-1 rounded-full",
                i < session.log.length ? (session.log[i] ? "bg-live" : "bg-destructive") : i === session.questionIndex ? "bg-brand" : "bg-border",
              )}
            />
          ))}
        </div>
      </div>

      <section className="flex flex-col gap-[22px] rounded-[20px] border border-border bg-card p-6 shadow-[0_24px_60px_rgba(0,0,0,0.18)] sm:p-8">
        <h1 className="font-heading text-[clamp(1.5rem,2.6vw,2rem)] leading-tight font-bold">{question.text}</h1>
        <div className="grid gap-3 md:grid-cols-2">
          {question.options.map((option, i) => (
            <AnswerOption
              key={option}
              letter={OPTION_LETTERS[i]}
              text={option}
              state={stateOf(i)}
              struck={session.hidden.includes(i)}
              picked={session.picked === i}
              disabled={answered || session.hidden.includes(i)}
              onPick={() => onPick(i)}
            />
          ))}
        </div>

        {answered && (
          <div
            role="status"
            className={cn("flex flex-col gap-1.5 rounded-[14px] border px-[18px] py-4", correct ? "border-live bg-success-bg" : "border-destructive bg-danger-bg")}
          >
            <span className="text-[17px] font-bold">
              {correct
                ? `Correct! +${session.lastGain} XP${session.streak >= 2 ? ` · ${session.streak} in a row` : ""}`
                : `Not quite. The answer is ${OPTION_LETTERS[question.answer]}: ${question.options[question.answer]}.`}
            </span>
            <span className="leading-relaxed">{question.why}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <Button
            variant="outline"
            onClick={onFifty}
            disabled={session.fiftyUsed || answered}
            className="h-12 rounded-full border-dashed border-brand bg-transparent px-5 font-mono font-bold text-brand-text hover:bg-transparent hover:text-brand-text disabled:opacity-35 dark:bg-transparent"
          >
            50/50 lifeline
          </Button>
          {answered && (
            <Button onClick={last ? onFinish : onNext} className="h-[52px] rounded-full bg-brand px-7 text-base font-bold text-brand-foreground hover:bg-brand/90">
              {last ? "Finish lesson" : "Next question"}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
