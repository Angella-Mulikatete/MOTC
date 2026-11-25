"use client";

import { useCallback, useMemo, useReducer } from "react";
import { recordRun, summarize } from "@/core/quiz";
import { usePersistentStore } from "@/hooks/use-persistent-store";
import { quizProgressStore, resetQuizProgress } from "../quiz-progress.store";
import { initialQuizState, quizReducer } from "../quiz.machine";

/** Screen state + saved progress; finishing a lesson records its best result. */
export function useQuiz() {
  const [state, dispatch] = useReducer(quizReducer, initialQuizState);
  const [progress, setProgress] = usePersistentStore(quizProgressStore);
  const summary = useMemo(() => summarize(progress), [progress]);

  const finish = useCallback(() => {
    if (state.screen !== "play") return;
    setProgress((p) => recordRun(p, state.lesson, state.session.correct, state.session.xp));
    dispatch({ type: "finish" });
  }, [state, setProgress]);

  return {
    state,
    progress,
    summary,
    open: (lesson: number) => dispatch({ type: "open", lesson }),
    pick: (option: number) => dispatch({ type: "pick", option }),
    applyFifty: () => dispatch({ type: "fifty" }),
    next: () => dispatch({ type: "next" }),
    toMap: () => dispatch({ type: "toMap" }),
    finish,
    reset: resetQuizProgress,
  };
}

export type QuizController = ReturnType<typeof useQuiz>;
