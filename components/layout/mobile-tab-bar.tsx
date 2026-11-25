"use client";

import { usePathname } from "next/navigation";
import { MobileTabLinks } from "./mobile-tab-links";

export function MobileTabBar() {
  return <MobileTabLinks pathname={usePathname()} />;
}
