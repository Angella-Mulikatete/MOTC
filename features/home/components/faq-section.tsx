import Link from "next/link";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { faqs } from "../home.content";

export function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-4 border-t border-line bg-subtle">
      <div className="mx-auto flex max-w-[820px] flex-col gap-9 px-4 py-16 md:px-8 md:py-24">
        <h2 id="faq-title" className="text-center font-heading text-[clamp(2.2rem,4vw,3.25rem)] font-bold tracking-[-0.02em]">
          Questions people ask
        </h2>
        <Accordion type="single" collapsible className="gap-3">
          {faqs.map(({ question, answer }) => (
            <AccordionItem
              key={question}
              value={question}
              className="rounded-2xl border border-border bg-card px-[22px] py-1.5 not-last:border-b"
            >
              <AccordionTrigger className="min-h-11 items-center text-[17px] font-semibold hover:no-underline">
                {question}
              </AccordionTrigger>
              <AccordionContent className="pb-4 text-base leading-relaxed text-fg-4">{answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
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
