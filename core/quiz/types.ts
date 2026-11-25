export interface Question {
  text: string;
  options: readonly string[];
  /** Index into `options`. */
  answer: number;
  why: string;
}

export interface Lesson {
  title: string;
  questions: readonly Question[];
}

/** Best result per lesson; `null` = not completed yet. */
export interface QuizProgress {
  bestStars: (number | null)[];
  bestXp: number[];
}
