import { newSession, sessionReducer, type Session, type SessionAction } from "@/core/quiz";
import { lessons } from "./quiz.content";

/** Screen state machine: map → play → result → (map | play). */
export type QuizState =
  | { screen: "map" }
  | { screen: "play"; lesson: number; session: Session }
  | { screen: "result"; lesson: number; session: Session };

export type QuizAction = { type: "open"; lesson: number } | { type: "finish" } | { type: "toMap" } | SessionAction;

export const initialQuizState: QuizState = { screen: "map" };

export function quizReducer(state: QuizState, action: QuizAction): QuizState {
  switch (action.type) {
    case "open":
      return { screen: "play", lesson: action.lesson, session: newSession() };
    case "toMap":
      return { screen: "map" };
    case "finish":
      return state.screen === "play" ? { ...state, screen: "result" } : state;
    default:
      if (state.screen !== "play") return state;
      return { ...state, session: sessionReducer(lessons[state.lesson], state.session, action) };
  }
}
