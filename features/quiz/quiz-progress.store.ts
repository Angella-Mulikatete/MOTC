import { emptyProgress, type QuizProgress } from "@/core/quiz";
import { createPersistentStore } from "@/lib/persistent-store";
import { lessons } from "./quiz.content";

const fresh = () => emptyProgress(lessons.length);

/** Quiz progress kept on this device. Resets if the stored shape no longer matches the lessons. */
export const quizProgressStore = createPersistentStore<QuizProgress>("motc-quiz", fresh(), (stored) => {
  const p = stored as Partial<QuizProgress>;
  const valid = p?.bestStars?.length === lessons.length && p?.bestXp?.length === lessons.length;
  return valid ? (p as QuizProgress) : fresh();
});

export const resetQuizProgress = () => quizProgressStore.set(fresh());
