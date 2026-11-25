import { cva, type VariantProps } from "class-variance-authority";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export interface QaItem {
  question: string;
  answer: string;
}

const itemVariants = cva("", {
  variants: {
    variant: {
      cards: "rounded-2xl border border-border bg-card px-[22px] py-1.5 not-last:border-b",
      divided: "border-line py-2.5 not-last:border-b",
    },
  },
  defaultVariants: { variant: "cards" },
});

interface QaAccordionProps extends VariantProps<typeof itemVariants> {
  items: readonly QaItem[];
  defaultOpen?: string;
}

/** FAQ / legal question list on shadcn Accordion; "cards" (Home) or "divided" (Support, Settings). */
export function QaAccordion({ items, variant, defaultOpen }: QaAccordionProps) {
  return (
    <Accordion type="single" collapsible defaultValue={defaultOpen} className={variant === "divided" ? "" : "gap-3"}>
      {items.map(({ question, answer }) => (
        <AccordionItem key={question} value={question} className={itemVariants({ variant })}>
          <AccordionTrigger className="min-h-11 items-center text-[17px] font-semibold hover:no-underline">{question}</AccordionTrigger>
          <AccordionContent className="pb-3 text-base leading-relaxed text-fg-4">{answer}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
