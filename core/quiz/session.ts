import { xpForCorrect } from "./scoring";
import type { Lesson } from "./types";

/** One run through a lesson. */
export interface Session {
  questionIndex: number;
  picked: number | null;
  streak: number;
  correct: number;
  xp: number;
  lastGain: number;
  /** Right/wrong per answered question, in order. */
  log: boolean[];
  fiftyUsed: boolean;
  hidden: number[];
}

export type SessionAction =
  | { type: "pick"; option: number }
  | { type: "fifty"; random?: () => number }
  | { type: "next" };

export const newSession = (): Session => ({
  questionIndex: 0,
  picked: null,
  streak: 0,
  correct: 0,
  xp: 0,
  lastGain: 0,
  log: [],
  fiftyUsed: false,
  hidden: [],
});

export const isAnswered = (s: Session) => s.picked !== null;
export const isLastQuestion = (s: Session, lesson: Lesson) => s.questionIndex >= lesson.questions.length - 1;

/** Pure reducer: illegal actions (double answer, second 50/50, …) return the same state. */
export function sessionReducer(lesson: Lesson, s: Session, action: SessionAction): Session {
  const question = lesson.questions[s.questionIndex];

  switch (action.type) {
    case "pick": {
      if (isAnswered(s) || s.hidden.includes(action.option)) return s;
      const ok = action.option === question.answer;
      const streak = ok ? s.streak + 1 : 0;
      const gain = ok ? xpForCorrect(streak) : 0;
      return { ...s, picked: action.option, streak, correct: s.correct + Number(ok), xp: s.xp + gain, lastGain: gain, log: [...s.log, ok] };
    }
    case "fifty": {
      if (s.fiftyUsed || isAnswered(s)) return s;
      const random = action.random ?? Math.random;
      const wrong = question.options.map((_, i) => i).filter((i) => i !== question.answer);
      const hidden = wrong.sort(() => random() - 0.5).slice(0, 2);
      return { ...s, fiftyUsed: true, hidden };
    }
    case "next": {
      if (!isAnswered(s) || isLastQuestion(s, lesson)) return s;
      return { ...s, questionIndex: s.questionIndex + 1, picked: null, hidden: [] };
    }
  }
}
