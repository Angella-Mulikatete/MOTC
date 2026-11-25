"use client";

import { usePathname } from "next/navigation";
import { MainNavLinks } from "./main-nav-links";

export function MainNav({ className }: { className?: string }) {
  return <MainNavLinks pathname={usePathname()} className={className} />;
}
