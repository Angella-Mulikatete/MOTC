import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Callout } from "@/components/shared/callout";
import { PageContainer, PageHeader, Surface } from "@/components/shared/page";
import { QaAccordion } from "@/components/shared/qa-accordion";
import { SupportForm } from "@/features/support/components/support-form";
import { supportFaqs } from "@/features/support/support.content";

export const metadata: Metadata = { title: "Support" };

export default function SupportPage() {
  return (
    <PageContainer>
      <PageHeader title="Support" description="Questions about an order? Send the desk a message." />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {/* The form reads ?ref= (runtime data), so it streams inside Suspense. */}
        <Suspense fallback={<Surface className="h-[560px] animate-pulse" aria-hidden="true" />}>
          <SupportForm />
        </Suspense>
        <div className="flex flex-col gap-5">
          <Surface aria-labelledby="faq-title" className="py-5">
            <h2 id="faq-title" className="mb-1.5 font-heading text-[22px] font-bold">
              Common questions
            </h2>
            <QaAccordion items={supportFaqs} variant="divided" defaultOpen={supportFaqs[0].question} />
          </Surface>
          <Callout icon={ShieldAlert}>
            Support will never ask for your seed phrase, private keys or PIN. Don’t include them in any message.
          </Callout>
        </div>
      </div>
    </PageContainer>
  );
}
