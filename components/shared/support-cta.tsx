import Link from "next/link";
import { Surface } from "@/components/shared/page";
import { Button } from "@/components/ui/button";

export function SupportCta() {
  return (
    <Surface className="flex flex-wrap items-center justify-between gap-5">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-heading text-[22px] font-bold">Still have a question?</h2>
        <p className="text-muted-foreground">The desk can help with any order. Keep your reference handy.</p>
      </div>
      <Button asChild className="h-auto rounded-xl bg-brand px-[22px] py-3.5 font-bold text-brand-foreground hover:bg-brand/90">
        <Link href="/support">Contact support</Link>
      </Button>
    </Surface>
  );
}
