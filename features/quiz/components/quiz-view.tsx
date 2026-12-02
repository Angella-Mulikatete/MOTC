"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useIsClient } from "@/hooks/use-is-client";
import { useQuiz } from "../hooks/use-quiz";
import { lessons } from "../quiz.content";
import { LessonPlayer } from "./lesson-player";
import { LessonResult } from "./lesson-result";
import { TrailHero } from "./trail-hero";
import { TrailMap } from "./trail-map";

/** Renders the screen the quiz state machine is on. */
export function QuizView() {
  const isClient = useIsClient();
  const quiz = useQuiz();
  const { state, progress, summary } = quiz;

  // Each screen change starts at the top, like a page navigation.
  // Block body on purpose: scrollTo returns a Promise in newer browsers, and an
  // effect must return only a cleanup function (or nothing).
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [state.screen]);

  if (!isClient) return <div aria-busy="true" aria-label="Loading quiz" className="h-[640px] animate-pulse bg-subtle" />;

  if (state.screen === "play") {
    return (
      <LessonPlayer
        lesson={lessons[state.lesson]}
        lessonNumber={state.lesson + 1}
        session={state.session}
        onPick={quiz.pick}
        onFifty={quiz.applyFifty}
        onNext={quiz.next}
        onFinish={quiz.finish}
        onExit={quiz.toMap}
      />
    );
  }

  if (state.screen === "result") {
    return (
      <LessonResult
        lesson={lessons[state.lesson]}
        lessonNumber={state.lesson + 1}
        session={state.session}
        totalXp={summary.xp}
        trailFinished={summary.finished}
        onRetry={() => quiz.open(state.lesson)}
        onContinue={quiz.toMap}
      />
    );
  }

  return (
    <>
      <TrailHero summary={summary} />
      <section className="relative overflow-hidden bg-how">
        <div className="relative z-10 mx-auto flex max-w-[1240px] flex-col items-center gap-6 px-4 pt-12 pb-24 md:px-8">
          <p className="max-w-[34rem] text-center text-[17px] text-fg-4">
            Five short lessons, three questions each. Finish one to unlock the next and climb toward Satoshi Scholar.
          </p>
          <div className="flex w-full justify-center overflow-x-auto">
            <TrailMap progress={progress} finished={summary.finished} onOpen={quiz.open} />
          </div>
          <Button variant="outline" onClick={quiz.reset} className="h-11 rounded-full border-input bg-transparent px-[18px] font-semibold text-fg-4 dark:bg-transparent">
            Reset progress
          </Button>
        </div>
      </section>
    </>
  );
}
