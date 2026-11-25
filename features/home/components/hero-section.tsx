import type { CSSProperties } from "react";
import { OrderBox } from "@/features/trade/components/order-box";
import { HeroIntro } from "./hero-intro";

const dotMask = {
  "--dot-mask": "radial-gradient(ellipse 70% 80% at 75% 45%, #000 10%, transparent 75%)",
} as CSSProperties;

export function HeroSection() {
  return (
    <section id="trade" style={dotMask} className="dot-grid scroll-mt-4 border-b border-line bg-subtle">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -right-30 size-160 rounded-full bg-glow blur-[90px]"
      />
      <div className="relative z-10 mx-auto grid max-w-[1240px] items-center gap-12 px-4 pt-12 pb-16 md:px-8 md:pt-[88px] md:pb-[72px] lg:grid-cols-2 lg:gap-16">
        <HeroIntro />
        <OrderBox />
      </div>
    </section>
  );
}
