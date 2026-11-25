import Link from "next/link";
import { mainNav } from "@/config/site";
import { isActiveHref } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Pure view; `pathname: null` renders without an active item (static fallback). */
export function MainNavLinks({ pathname, className }: { pathname: string | null; className?: string }) {
  return (
    <nav aria-label="Main" className={cn("flex flex-wrap gap-1", className)}>
      {mainNav.map(({ label, href }) => {
        const active = isActiveHref(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-[10px] px-4 py-[11px] text-[15px] font-medium text-fg-4 transition-colors hover:text-strong",
              active && "bg-nav-active font-semibold text-strong",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
