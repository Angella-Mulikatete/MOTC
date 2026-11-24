"use client";

import { usePathname } from "next/navigation";

/** Returns a predicate telling whether a nav href matches the current route. */
export function useActiveHref() {
  const pathname = usePathname();
  return (href: string) => {
    const path = href.split("#")[0] || "/";
    if (href.includes("#")) return false; // in-page anchors are never "current page"
    return path === "/" ? pathname === "/" : pathname.startsWith(path);
  };
}
