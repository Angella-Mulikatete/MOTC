import { Zap } from "lucide-react";
import { heroHighlights } from "../home.content";

export function HeroIntro() {
  return (
    <div className="flex flex-col gap-[26px]">
      <span className="flex items-center gap-2 self-start rounded-full border border-input bg-card px-3.5 py-2 text-sm font-medium text-fg-2">
        <Zap aria-hidden="true" className="size-4 text-brand-text" />
        Trusted OTC desk · Uganda
      </span>
      <h1 className="font-heading text-[clamp(2.8rem,5.4vw,4.6rem)] leading-[1.02] font-bold tracking-[-0.03em]">
        Buy &amp; sell <span className="text-brand-text">Bitcoin</span> with mobile money.
      </h1>
      <p className="max-w-lg text-lg leading-[1.55] text-fg-4 md:text-xl">
        MTN and Airtel, settled over Lightning. Your rate locks the moment you confirm.
      </p>
      <ul className="flex flex-wrap gap-x-7 gap-y-3.5 text-[15px] font-medium text-fg-2">
        {heroHighlights.map(({ label, icon: Icon }) => (
          <li key={label} className="flex items-center gap-2">
            <Icon aria-hidden="true" className="size-5 text-brand-text" />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
