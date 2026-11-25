import type { LucideIcon } from "lucide-react";
import { ArrowLeftRight, CircleHelp, House, List, Settings } from "lucide-react";

export const siteConfig = {
  name: "MOTC Uganda",
  tagline: "Bitcoin, the mobile-money way.",
  description: "Buy and sell Bitcoin over Lightning with MTN and Airtel mobile money in Uganda.",
  year: 2026,
} as const;

export interface NavItem {
  label: string;
  href: string;
}

export interface TabItem extends NavItem {
  icon: LucideIcon;
}

export const mainNav: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Guide", href: "/guide" },
  { label: "Quiz", href: "/learn" },
  { label: "Support", href: "/support" },
  { label: "Settings", href: "/settings" },
];

/** Bottom tab bar on small screens (mirrors the mobile designs). */
export const mobileTabs: TabItem[] = [
  { label: "Home", href: "/", icon: House },
  { label: "OTC", href: "/#trade", icon: ArrowLeftRight },
  { label: "Orders", href: "/transactions", icon: List },
  { label: "Support", href: "/support", icon: CircleHelp },
  { label: "Settings", href: "/settings", icon: Settings },
];

export const footerNav: NavItem[] = [
  { label: "Buy & sell", href: "/#trade" },
  { label: "How it works", href: "/#how" },
  { label: "FAQ", href: "/#faq" },
  { label: "Quiz", href: "/learn" },
  { label: "Support", href: "/support" },
  { label: "Legal", href: "/settings#legal" },
];

export const socialLinks: NavItem[] = [
  { label: "Instagram", href: "https://instagram.com" },
  { label: "X", href: "https://x.com" },
  { label: "TikTok", href: "https://tiktok.com" },
];
