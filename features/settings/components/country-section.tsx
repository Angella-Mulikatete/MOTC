import { Surface } from "@/components/shared/page";
import { StatusDot } from "@/components/shared/status-dot";

const FLAG_STRIPES = ["#000000", "#FCDC04", "#D90000", "#000000", "#FCDC04", "#D90000"];

function UgandaFlag() {
  return (
    <div role="img" aria-label="Flag of Uganda" className="relative flex h-[100px] w-[150px] shrink-0 flex-col overflow-hidden rounded-xl ring-1 ring-input">
      {FLAG_STRIPES.map((color, i) => (
        <div key={i} className="flex-1" style={{ background: color }} />
      ))}
      <div className="absolute top-1/2 left-1/2 size-[38px] -translate-1/2 rounded-full bg-white" />
    </div>
  );
}

export function CountrySection() {
  return (
    <Surface aria-labelledby="country" className="flex flex-wrap items-center gap-8">
      <UgandaFlag />
      <div className="flex flex-[999_1_400px] flex-col gap-2.5">
        <span className="text-[13px] font-semibold tracking-[0.08em] text-brand-text uppercase">Country of operation</span>
        <h2 id="country" className="font-heading text-[34px] font-bold">
          Uganda
        </h2>
        <p className="leading-relaxed text-fg-4">We currently serve customers in Ugandan shillings (UGX) through MTN and Airtel Money.</p>
        <span className="flex items-center gap-2 self-start rounded-full bg-success-bg px-3.5 py-2 text-sm font-semibold text-success-fg">
          <StatusDot tone="live" />
          Live in Uganda today
        </span>
      </div>
    </Surface>
  );
}
