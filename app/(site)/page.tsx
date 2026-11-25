import { FaqSection } from "@/features/home/components/faq-section";
import { HeroSection } from "@/features/home/components/hero-section";
import { HowItWorksSection } from "@/features/home/components/how-it-works-section";
import { QuizTeaser } from "@/features/home/components/quiz-teaser";

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <HowItWorksSection />
      <QuizTeaser />
      <FaqSection />
    </>
  );
}
