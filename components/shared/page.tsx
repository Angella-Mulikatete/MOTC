import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Standard content page: centred column with the design's spacing. */
export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto flex w-full max-w-[1240px] flex-col gap-8 px-4 pt-10 pb-24 md:gap-10 md:px-8 md:pt-14 md:pb-20", className)}>
      {children}
    </div>
  );
}

export function PageHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h1 className="font-heading text-[clamp(2.2rem,4vw,3rem)] font-bold tracking-[-0.02em]">{title}</h1>
      <p className="text-[17px] text-muted-foreground">{description}</p>
    </div>
  );
}

/** Bordered surface used for page sections. */
export function Surface({ children, className, ...props }: React.ComponentProps<"section">) {
  return (
    <section className={cn("rounded-[20px] border border-border bg-card p-6 sm:p-8", className)} {...props}>
      {children}
    </section>
  );
}
