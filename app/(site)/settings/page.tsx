import type { Metadata } from "next";
import { PageContainer, PageHeader, Surface } from "@/components/shared/page";
import { QaAccordion } from "@/components/shared/qa-accordion";
import { CountrySection } from "@/features/settings/components/country-section";
import { PreferencesSection } from "@/features/settings/components/preferences-section";
import { legalItems } from "@/features/settings/settings.content";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <PageContainer>
      <PageHeader title="Settings" description="Preferences are saved on this device." />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <PreferencesSection />
        <Surface id="legal" aria-labelledby="legal-title" className="scroll-mt-4 py-5">
          <h2 id="legal-title" className="mb-1.5 font-heading text-[22px] font-bold">
            Legal
          </h2>
          <QaAccordion items={legalItems} variant="divided" />
        </Surface>
      </div>
      <CountrySection />
    </PageContainer>
  );
}
