import type { Metadata } from "next";
import { QuizView } from "@/features/quiz/components/quiz-view";

export const metadata: Metadata = { title: "Bitcoin trail quiz" };

export default function LearnPage() {
  return <QuizView />;
}
