import Link from "next/link";
import { footerNav, siteConfig, socialLinks } from "@/config/site";
import { LogoMark } from "./logo";

const linkClass = "py-2.5 text-fg-4 transition-colors hover:text-strong";

export function SiteFooter() {
  return (
    <footer className="border-t border-line pb-24 md:pb-0">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-6 px-4 pt-10 pb-6 md:px-8">
        <div className="flex items-center gap-3">
          <LogoMark />
          <div className="flex flex-col">
            <span className="font-heading font-bold">{siteConfig.name}</span>
            <span className="text-sm text-muted-foreground">{siteConfig.tagline}</span>
          </div>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
          {footerNav.map(({ label, href }) => (
            <Link key={label} href={href} className={linkClass}>
              {label}
            </Link>
          ))}
          {socialLinks.map(({ label, href }) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
              {label}
            </a>
          ))}
        </nav>
      </div>
      <div className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-3 border-t border-line px-4 pt-[18px] pb-8 text-[13px] text-muted-2 md:px-8">
        <span>
          © {siteConfig.year} {siteConfig.name}. All rights reserved.
        </span>
        <span>MTN &amp; Airtel mobile money · Uganda · UGX</span>
      </div>
    </footer>
  );
}
