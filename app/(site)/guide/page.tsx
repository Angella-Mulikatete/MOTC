import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page";
import { SupportCta } from "@/components/shared/support-cta";
import { GoodToKnow } from "@/features/guide/components/good-to-know";
import { GuideFlowCard } from "@/features/guide/components/guide-flow-card";
import { guideFlows } from "@/features/guide/guide.content";

export const metadata: Metadata = { title: "Guide" };

export default function GuidePage() {
  return (
    <PageContainer>
      <PageHeader title="Guide" description="Everything you need to buy or sell Bitcoin with the desk." />
      <div className="grid gap-5 lg:grid-cols-2">
        {guideFlows.map((flow) => (
          <GuideFlowCard key={flow.side} {...flow} />
        ))}
      </div>
      <GoodToKnow />
      <SupportCta />
    </PageContainer>
  );
}
