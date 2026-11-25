import { levelFor } from "./scoring";
import type { QuizProgress } from "./types";

export const emptyProgress = (lessonCount: number): QuizProgress => ({
  bestStars: Array(lessonCount).fill(null),
  bestXp: Array(lessonCount).fill(0),
});

/** The first lesson not yet completed, or -1 when the trail is finished. */
export const currentLesson = (p: QuizProgress) => p.bestStars.findIndex((s) => s === null);

export type LessonStatus = "done" | "current" | "locked";

export function lessonStatus(p: QuizProgress, index: number): LessonStatus {
  if (p.bestStars[index] !== null) return "done";
  return index === currentLesson(p) ? "current" : "locked";
}

/** Keeps the best stars and best XP seen for a lesson. */
export function recordRun(p: QuizProgress, index: number, stars: number, xp: number): QuizProgress {
  const bestStars = [...p.bestStars];
  const bestXp = [...p.bestXp];
  bestStars[index] = Math.max(bestStars[index] ?? 0, stars);
  bestXp[index] = Math.max(bestXp[index], xp);
  return { bestStars, bestXp };
}

export function summarize(p: QuizProgress) {
  const lessonsDone = p.bestStars.filter((s) => s !== null).length;
  return {
    lessonsDone,
    stars: p.bestStars.reduce<number>((t, s) => t + (s ?? 0), 0),
    xp: p.bestXp.reduce((t, x) => t + x, 0),
    level: levelFor(lessonsDone),
    finished: currentLesson(p) === -1,
  };
}
