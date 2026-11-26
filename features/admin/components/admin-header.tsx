import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/admin/actions";
import { LogoMark } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { currentAdmin } from "@/server/admin/current-admin";

const NAV = [
  { href: "/admin", label: "Orders" },
  { href: "/admin/reconciliation", label: "Reconciliation" },
  { href: "/admin/limits", label: "Limits" },
  { href: "/admin/settings", label: "Trading & float" },
];

export function AdminHeader() {
  return (
    <header className="border-b border-line bg-subtle">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-4 py-3 md:px-8">
        <div className="flex items-center gap-6">
          <Link href="/admin" className="flex items-center gap-2.5 font-heading font-bold">
            <LogoMark className="size-8 text-lg" />
            MOTC <span className="font-medium text-muted-foreground">Ops</span>
          </Link>
          <nav aria-label="Ops" className="flex gap-1 text-sm">
            {NAV.map(({ href, label }) => (
              <Link key={href} href={href} className="rounded-lg px-3 py-2 text-fg-4 hover:bg-nav-active hover:text-strong">
                {label}
              </Link>
            ))}
          </nav>
        </div>
        <Suspense fallback={<span className="text-sm text-muted-foreground">…</span>}>
          <SignedInAs />
        </Suspense>
      </div>
    </header>
  );
}

async function SignedInAs() {
  const admin = await currentAdmin();
  if (!admin) return null;
  return (
    <form action={signOut} className="flex items-center gap-3 text-sm">
      <span className="text-muted-foreground">
        {admin.email} · <span className="font-medium text-fg-3">{admin.role}</span>
      </span>
      <Button type="submit" variant="outline" size="sm" className="border-input bg-transparent dark:bg-transparent">
        Sign out
      </Button>
    </form>
  );
}
