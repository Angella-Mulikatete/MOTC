import type { Metadata } from "next";
import { Suspense } from "react";
import { kampalaTime } from "@/features/admin/components/admin-status";
import { TradingToggle } from "@/features/admin/components/trading-toggle";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminQueries } from "@/server/admin/admin-queries";
import { requireAdmin } from "@/server/admin/current-admin";

export const metadata: Metadata = { title: "Trading & float" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
      <TradingAndFloat />
    </Suspense>
  );
}

async function TradingAndFloat() {
  const admin = await requireAdmin();
  const [trading, balance] = await Promise.all([adminQueries.trading(), adminQueries.lightningBalanceSats()]);

  return (
    <>
      <h1 className="font-heading text-3xl font-bold">Trading & float</h1>
      <div className="grid gap-5 md:grid-cols-2">
        {(["buy", "sell"] as const).map((side) => {
          const s = trading[side];
          return (
            <section key={side} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-heading text-lg font-bold capitalize">{side}ing</h2>
                <span className={cn("rounded-full px-3 py-1 text-xs font-bold", s.paused ? "bg-danger-bg text-destructive" : "bg-success-bg text-success-fg")}>
                  {s.paused ? "Paused" : "Open"}
                </span>
              </div>
              {s.paused && (
                <p className="text-sm text-fg-4">
                  {s.reason} · by {s.by}
                  {s.at && ` · ${kampalaTime(s.at)}`}
                </p>
              )}
              <TradingToggle side={side} paused={s.paused} canEdit={admin.role === "operator"} />
            </section>
          );
        })}
      </div>
      <section className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-5">
        <h2 className="font-heading text-lg font-bold">Lightning float</h2>
        <p className="font-mono text-2xl">{balance === undefined ? "Unavailable" : `${formatNumber(balance)} sats`}</p>
        <p className="text-sm text-muted-foreground">Spendable balance on the desk&apos;s Lightning wallet. Mobile money balances are not available through the provider APIs yet.</p>
      </section>
    </>
  );
}
