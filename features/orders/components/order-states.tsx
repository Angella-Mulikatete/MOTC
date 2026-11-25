import Link from "next/link";
import { Button } from "@/components/ui/button";

export function OrderSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading order" className="flex animate-pulse flex-col gap-10">
      <div className="h-4 w-16 rounded bg-muted" />
      <div className="h-12 w-2/3 rounded-xl bg-muted" />
      <div className="h-16 rounded-2xl bg-muted" />
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="h-80 rounded-3xl bg-muted" />
        <div className="h-80 rounded-3xl bg-muted" />
      </div>
    </div>
  );
}

export function OrderMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <h1 className="font-heading text-3xl font-bold">{title}</h1>
      <p className="text-fg-4">{body}</p>
      <Button asChild className="h-12 rounded-full bg-brand px-6 font-bold text-brand-foreground hover:bg-brand/90">
        <Link href="/#trade">Start an order</Link>
      </Button>
    </div>
  );
}
