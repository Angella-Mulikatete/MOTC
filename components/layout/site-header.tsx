import { LiveBadge } from "@/features/rates/live-badge";
import { RatePill } from "@/features/rates/rate-pill";
import { Logo } from "./logo";
import { MainNav } from "./main-nav";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-4 py-4 md:px-8">
        <Logo />
        <MainNav className="hidden lg:flex" />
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
