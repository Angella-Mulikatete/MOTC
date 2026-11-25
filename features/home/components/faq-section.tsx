import Link from "next/link";
import { QaAccordion } from "@/components/shared/qa-accordion";
import { faqs } from "../home.content";

export function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-4 border-t border-line bg-subtle">
      <div className="mx-auto flex max-w-[820px] flex-col gap-9 px-4 py-16 md:px-8 md:py-24">
        <h2 id="faq-title" className="text-center font-heading text-[clamp(2.2rem,4vw,3.25rem)] font-bold tracking-[-0.02em]">
          Questions people ask
        </h2>
        <QaAccordion items={faqs} variant="cards" />
        <p className="text-center text-muted-foreground">
          Something else?{" "}
          <Link href="/support" className="font-semibold text-brand-text hover:text-buy-fg">
            Contact the desk
          </Link>
        </p>
      </div>
    </section>
  );
}
