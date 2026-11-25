import { Suspense } from "react";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { MobileTabLinks } from "@/components/layout/mobile-tab-links";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">{children}</main>
      <SiteFooter />
      <Suspense fallback={<MobileTabLinks pathname={null} />}>
        <MobileTabBar />
      </Suspense>
    </>
  );
}
