import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand font-heading text-xl font-bold text-brand-foreground",
        className,
      )}
    >
      ₿
    </span>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-foreground">
      <LogoMark />
      <span className="font-heading text-[19px] font-bold">
        MOTC <span className="font-medium text-muted-foreground">Uganda</span>
      </span>
    </Link>
  );
}
