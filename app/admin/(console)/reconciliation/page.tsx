import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { kampalaTime } from "@/features/admin/components/admin-status";
import { actorLabel, FINDING_LABEL } from "@/features/admin/components/ops-labels";
import { ResolveFindingForm } from "@/features/admin/components/resolve-finding-form";
import { adminQueries } from "@/server/admin/admin-queries";
import { requireAdmin } from "@/server/admin/current-admin";

export const metadata: Metadata = { title: "Reconciliation" };

export default function ReconciliationPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading findings…</p>}>
      <Findings />
    </Suspense>
  );
}

async function Findings() {
  const admin = await requireAdmin();
  const { open, resolved } = await adminQueries.findings();

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-3xl font-bold">Reconciliation</h1>
        <p className="text-sm text-muted-foreground">
          Every 5 minutes (and nightly over 7 days) the worker asks the providers what happened to each order&apos;s money and flags anything that
          doesn&apos;t match. Fix the money on the order first (refund, retry), then resolve the finding here.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-bold">Open ({open.length})</h2>
        {open.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card px-6 py-10 text-center text-muted-foreground">Everything reconciles.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {open.map((f) => (
              <li key={f.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/admin/orders/${f.orderRef}`} className="font-mono font-semibold text-brand-text hover:underline">
                    {f.orderRef}
                  </Link>
                  <span className="text-sm capitalize text-muted-foreground">{f.side}</span>
                  <span className="rounded-full bg-danger-bg px-3 py-1 text-xs font-bold text-destructive">{FINDING_LABEL[f.kind] ?? f.kind}</span>
                </div>
                <p className="text-sm">{f.detail}</p>
                <p className="text-xs text-muted-foreground">
                  Found {kampalaTime(f.foundAt)} · last seen {kampalaTime(f.lastSeenAt)}
                </p>
                {admin.role === "operator" && <ResolveFindingForm id={f.id} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      {resolved.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-lg font-bold">Recently resolved</h2>
          <ul className="flex flex-col divide-y divide-line rounded-2xl border border-border bg-card">
            {resolved.map((f) => (
              <li key={f.id} className="grid gap-1 px-5 py-3 text-sm sm:grid-cols-[9rem_1fr]">
                <Link href={`/admin/orders/${f.orderRef}`} className="font-mono text-brand-text hover:underline">
                  {f.orderRef}
                </Link>
                <span>
                  {FINDING_LABEL[f.kind] ?? f.kind} · <span className="text-fg-4">{f.resolution}</span>
                  <span className="block text-xs text-muted-foreground">
                    {actorLabel(f.resolvedBy)} · {f.resolvedAt && kampalaTime(f.resolvedAt)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
