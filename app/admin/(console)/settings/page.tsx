import type { Metadata } from "next";
import { Suspense } from "react";
import { kampalaTime } from "@/features/admin/components/admin-status";
import { actorLabel } from "@/features/admin/components/ops-labels";
import { TradingToggle } from "@/features/admin/components/trading-toggle";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminQueries } from "@/server/admin/admin-queries";
import type { FloatReading } from "@/server/admin/settings-repository";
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
  const [trading, treasury] = await Promise.all([adminQueries.trading(), adminQueries.treasury()]);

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
                  {s.reason} · by {actorLabel(s.by)}
                  {s.at && ` · ${kampalaTime(s.at)}`}
                  {s.by === "system:treasury" && <span className="block text-muted-foreground">Resumes by itself once the float is back above its minimum.</span>}
                  {s.by === "system:breaker" && <span className="block text-muted-foreground">Check the failed payouts in Needs review, then resume.</span>}
                </p>
              )}
              <TradingToggle side={side} paused={s.paused} canEdit={admin.role === "operator"} />
            </section>
          );
        })}
      </div>
      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-lg font-bold">Float balances</h2>
          <span className="text-xs text-muted-foreground">{treasury ? `Checked ${kampalaTime(treasury.at)}` : "Not checked yet"}</span>
        </div>
        {treasury ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-xs tracking-wider text-muted-foreground uppercase">
                <tr>
                  {["Account", "Pays out", "Balance", "Minimum", ""].map((h) => (
                    <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {treasury.readings.map((r) => (
                  <tr key={r.account} className="border-t border-line">
                    <td className="py-2 pr-4 font-semibold">{r.account === "lightning" ? "Lightning" : r.account.toUpperCase()}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{r.account === "lightning" ? "Buys" : "Sells"}</td>
                    <td className="py-2 pr-4 font-mono tabular-nums">{r.balance === undefined ? "—" : `${formatNumber(r.balance)} ${r.unit === "sats" ? "sats" : "UGX"}`}</td>
                    <td className="py-2 pr-4 font-mono tabular-nums text-muted-foreground">{formatNumber(r.min)}</td>
                    <td className="py-2"><FloatBadge reading={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <p className="text-sm text-muted-foreground">
          The worker checks every minute. A float below its minimum pauses the side that pays out of it; payouts also check the float right before sending.
        </p>
      </section>
    </>
  );
}

function FloatBadge({ reading }: { reading: FloatReading }) {
  const [label, tone] = reading.error ? ["Unavailable", "bg-subtle text-fg-4"] : reading.low ? ["Low", "bg-danger-bg text-destructive"] : ["OK", "bg-success-bg text-success-fg"];
  return (
    <span title={reading.error} className={cn("rounded-full px-3 py-1 text-xs font-bold", tone)}>
      {label}
    </span>
  );
}
