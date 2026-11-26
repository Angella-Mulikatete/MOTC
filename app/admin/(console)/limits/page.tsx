import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { TRADE_LIMIT_FIELDS, type SideLimits } from "@/core/limits";
import { kampalaTime } from "@/features/admin/components/admin-status";
import { GlobalLimitsForm } from "@/features/admin/components/global-limits-form";
import { LimitOverrideForm } from "@/features/admin/components/limit-override-form";
import { actorLabel, LIMIT_LABEL } from "@/features/admin/components/ops-labels";
import { RemoveOverrideForm } from "@/features/admin/components/remove-override-form";
import { formatNumber } from "@/lib/format";
import { adminQueries } from "@/server/admin/admin-queries";
import { requireAdmin } from "@/server/admin/current-admin";

export const metadata: Metadata = { title: "Limits" };

export default function LimitsPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading limits…</p>}>
      <Limits />
    </Suspense>
  );
}

const ugx = (n: number) => `${formatNumber(n)} UGX`;

async function Limits() {
  const admin = await requireAdmin();
  const operator = admin.role === "operator";
  const { global, overrides } = await adminQueries.limits();

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-3xl font-bold">Limits</h1>
        <p className="text-sm text-muted-foreground">
          Quotes check the per-trade size; new orders also check the number&apos;s 24-hour and 30-day totals. Right before a payout, the per-trade
          maximum and the desk&apos;s hourly cap are checked again; a payout over either waits in review.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {(["buy", "sell"] as const).map((side) => {
          const { limits, audit } = global[side];
          return (
            <Card key={side} title={`${side === "buy" ? "Buying" : "Selling"}`}>
              <p className="text-xs text-muted-foreground">
                {audit ? `${audit.reason} · ${actorLabel(audit.updatedBy)} · ${kampalaTime(audit.updatedAt)}` : "Default limits (not edited yet)"}
              </p>
              {operator ? <GlobalLimitsForm side={side} limits={limits} /> : <LimitFacts limits={limits} />}
            </Card>
          );
        })}
      </div>

      <Card title={`Per-number overrides (${overrides.length})`}>
        <p className="text-sm text-muted-foreground">Raise limits for a trusted trader, or lower them. A maximum of 0 blocks the number on that side.</p>
        {overrides.length > 0 && (
          <ul className="flex flex-col divide-y divide-line">
            {overrides.map((o) => (
              <li key={o.id} className="grid gap-2 py-3 text-sm md:grid-cols-[1fr_18rem]">
                <div className="flex flex-col gap-1">
                  <span>
                    <span className="font-mono font-semibold">{o.msisdnMasked}</span> <span className="capitalize text-muted-foreground">· {o.side}</span>
                  </span>
                  <span className="font-mono text-xs">
                    {TRADE_LIMIT_FIELDS.filter((f) => o.limits[f] !== undefined)
                      .map((f) => `${LIMIT_LABEL[f]}: ${ugx(o.limits[f]!)}`)
                      .join(" · ")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {o.reason} · {actorLabel(o.updatedBy)} · {kampalaTime(o.updatedAt)}
                  </span>
                </div>
                {operator && <RemoveOverrideForm id={o.id} label={o.msisdnMasked} />}
              </li>
            ))}
          </ul>
        )}
        {operator && (
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <h3 className="font-heading font-bold">Add or update an override</h3>
            <LimitOverrideForm />
          </div>
        )}
      </Card>
    </>
  );
}

function LimitFacts({ limits }: { limits: SideLimits }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[13rem_1fr]">
      {(Object.keys(LIMIT_LABEL) as (keyof typeof LIMIT_LABEL)[]).map((f) => (
        <div key={f} className="contents">
          <dt className="text-muted-foreground">{LIMIT_LABEL[f]}</dt>
          <dd className="font-mono">{ugx(limits[f])}</dd>
        </div>
      ))}
    </dl>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-heading text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
