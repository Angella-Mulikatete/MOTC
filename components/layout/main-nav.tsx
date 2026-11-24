"use client";

import Link from "next/link";
import { mainNav } from "@/config/site";
import { useActiveHref } from "@/hooks/use-active-href";
import { cn } from "@/lib/utils";

export function MainNav({ className }: { className?: string }) {
  const isActive = useActiveHref();

  return (
    <nav aria-label="Main" className={cn("flex flex-wrap gap-1", className)}>
      {mainNav.map(({ label, href }) => {
        const active = isActive(href);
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
