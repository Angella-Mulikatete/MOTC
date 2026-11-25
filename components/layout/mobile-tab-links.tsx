import Link from "next/link";
import { mobileTabs } from "@/config/site";
import { isActiveHref } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Pure view; `pathname: null` renders without an active tab (static fallback). */
export function MobileTabLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="App"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-subtle px-1.5 pt-2 pb-[max(env(safe-area-inset-bottom),12px)] md:hidden"
    >
      {mobileTabs.map(({ label, href, icon: Icon }) => {
        const active = isActiveHref(pathname, href);
        return (
          <Link
            key={label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 flex-col items-center gap-1 py-1.5 text-[11px] font-medium text-muted-foreground",
              active && "font-semibold text-brand-text",
            )}
          >
            <Icon className="size-[22px]" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
