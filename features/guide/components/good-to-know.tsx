import { cn } from "@/lib/utils";
import { goodToKnow } from "../guide.content";

export function GoodToKnow() {
  return (
    <section aria-labelledby="good-to-know" className="flex flex-col gap-5">
      <h2 id="good-to-know" className="mt-4 font-heading text-[28px] font-bold">
        Good to know
      </h2>
      <div className="grid gap-5 md:grid-cols-3">
        {goodToKnow.map(({ title, text, icon: Icon, warning }) => (
          <div
            key={title}
            className={cn(
              "flex flex-col gap-3 rounded-[20px] border p-7",
              warning ? "border-warning-line bg-warning-bg" : "border-border bg-card",
            )}
          >
            <Icon aria-hidden="true" className="size-[26px] text-brand-text" />
            <h3 className="font-heading text-xl font-bold">{title}</h3>
            <p className={cn("leading-relaxed", warning ? "text-warning-fg" : "text-muted-foreground")}>{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
