export const BASE_XP = 100;
export const STREAK_BONUS_XP = 25;

/** XP for a correct answer given the streak *including* this answer (1 = first in a row). */
export const xpForCorrect = (streak: number) => BASE_XP + STREAK_BONUS_XP * Math.max(0, streak - 1);

/** Best possible XP for a lesson of `n` questions (every answer right). */
export const maxLessonXp = (n: number) => Array.from({ length: n }, (_, i) => xpForCorrect(i + 1)).reduce((a, b) => a + b, 0);

const LEVELS = [
  { minLessons: 5, name: "Satoshi Scholar" },
  { minLessons: 4, name: "Hodler" },
  { minLessons: 2, name: "Sat Stacker" },
  { minLessons: 0, name: "Curious Pleb" },
] as const;

export type LevelName = (typeof LEVELS)[number]["name"];

export const levelFor = (lessonsDone: number): LevelName => LEVELS.find((l) => lessonsDone >= l.minLessons)!.name;
