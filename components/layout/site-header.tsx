import { Suspense } from "react";
import { LiveBadge } from "@/features/rates/live-badge";
import { RatePill } from "@/features/rates/rate-pill";
import { Logo } from "./logo";
import { MainNav } from "./main-nav";
import { MainNavLinks } from "./main-nav-links";
import { ThemeToggle } from "./theme-toggle";

const navClass = "hidden lg:flex";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-4 py-4 md:px-8">
        <Logo />
        {/* The pathname is runtime data on dynamic routes; render a static nav until it streams in. */}
        <Suspense fallback={<MainNavLinks pathname={null} className={navClass} />}>
          <MainNav className={navClass} />
        </Suspense>
        <div className="flex items-center gap-2.5">
          <LiveBadge className="sm:hidden" />
          <div className="hidden sm:block">
            <RatePill />
          </div>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
