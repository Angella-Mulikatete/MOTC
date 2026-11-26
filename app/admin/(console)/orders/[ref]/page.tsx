import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AdminStatus, kampalaTime } from "@/features/admin/components/admin-status";
import { actorLabel, FINDING_LABEL } from "@/features/admin/components/ops-labels";
import { OrderActionsForm } from "@/features/admin/components/order-actions-form";
import { formatMoney, formatNumber } from "@/lib/format";
import { adminQueries, type OrderDetail } from "@/server/admin/admin-queries";
import { requireAdmin } from "@/server/admin/current-admin";

export const metadata: Metadata = { title: "Order" };

export default function AdminOrderPage({ params }: PageProps<"/admin/orders/[ref]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading order…</p>}>
      <AdminOrder params={params} />
    </Suspense>
  );
}

async function AdminOrder({ params }: { params: PageProps<"/admin/orders/[ref]">["params"] }) {
  const admin = await requireAdmin();
  const { ref } = await params;
  const detail = await adminQueries.orderDetail(ref.toUpperCase(), admin);
  if (!detail) notFound();
  const { order } = detail;

  return (
    <>
      <Link href="/admin" className="text-sm text-fg-4 hover:text-strong">← Orders</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-bold">{order.ref}</h1>
        <AdminStatus status={order.status} />
        <span className="text-sm text-muted-foreground capitalize">{order.side} · {order.network.toUpperCase()}</span>
      </div>

      {order.status === "NEEDS_REVIEW" && (
        <Section title="Resolve">
          <p className="text-sm text-fg-4">Why it is in review: {order.history.at(-1)?.reason ?? "—"}</p>
          {admin.role === "operator" ? (
            <OrderActionsForm orderRef={order.ref} side={order.side} />
          ) : (
            <p className="text-sm text-muted-foreground">Viewers can&apos;t take actions. Ask an operator.</p>
          )}
        </Section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Order">
          <Facts
            rows={[
              ["Customer pays", formatMoney(order.quote.youPay)],
              ["Customer receives", formatMoney(order.quote.youReceive)],
              ["Locked rate", `1 BTC = ${formatNumber(order.quote.rateUgxPerBtc)} UGX`],
              ["Fee", `${formatNumber(order.quote.feeUgx)} UGX (${order.quote.feeBps / 100}%)`],
              ["Phone", detail.phone],
              ["Lightning address", order.lightningAddress ?? "—"],
              ["Created", kampalaTime(order.createdAt)],
            ]}
          />
        </Section>
        <PaymentLegs detail={detail} />
      </div>

      {detail.findings.length > 0 && (
        <Section title="Reconciliation">
          <ul className="flex flex-col gap-2 text-sm">
            {detail.findings.map((f) => (
              <li key={f.id} className="flex flex-col gap-0.5">
                <span>
                  <span className="font-semibold">{FINDING_LABEL[f.kind] ?? f.kind}</span>
                  {f.resolvedAt ? <span className="text-success-fg"> · resolved</span> : <span className="text-destructive"> · open</span>}
                </span>
                <span className="text-fg-4">{f.detail}</span>
                {f.resolvedAt && (
                  <span className="text-muted-foreground">
                    {f.resolution} · {actorLabel(f.resolvedBy)} · {kampalaTime(f.resolvedAt)}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {detail.findings.some((f) => !f.resolvedAt) && (
            <Link href="/admin/reconciliation" className="text-sm font-semibold text-brand-text hover:underline">Resolve on the Reconciliation page →</Link>
          )}
        </Section>
      )}

      <Section title="Audit trail">
        <ol className="flex flex-col gap-2 text-sm">
          {order.history.map((h, i) => (
            <li key={i} className="grid gap-1 border-b border-line pb-2 last:border-0 sm:grid-cols-[13rem_1fr]">
              <span className="text-muted-foreground">{kampalaTime(h.at)}</span>
              <span>
                <span className="font-mono">{h.from} → {h.to}</span>
                <span className="text-muted-foreground"> · {h.actor ?? "system"}</span>
                {h.reason && <span className="block text-fg-4">{h.reason}</span>}
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={`Provider callbacks (${detail.events.length})`}>
        {detail.events.length === 0 ? (
          <p className="text-sm text-muted-foreground">None received. The workflow relies on status polling.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {detail.events.map((e) => (
              <li key={`${e.provider}:${e.eventId}`} className="flex flex-col gap-1 text-sm">
                <span>
                  <span className="font-semibold uppercase">{e.provider}</span> · {kampalaTime(e.receivedAt)} · {e.processedAt ? "processed" : "not processed"}
                </span>
                <pre className="overflow-x-auto rounded-lg bg-subtle p-3 font-mono text-xs">{JSON.stringify(e.payload, null, 2)}</pre>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function PaymentLegs({ detail }: { detail: OrderDetail }) {
  const { collection, payout, lnPayment, order } = detail;
  const momoRows = (label: string, m: typeof collection): [string, string][] =>
    m ? [[label, `${formatNumber(m.amountUgx)} UGX · ${m.status}`], [`${label} ref`, m.providerRef], ...(m.reason ? [[`${label} note`, m.reason] as [string, string]] : [])] : [];

  return (
    <Section title="Payment legs">
      <Facts
        rows={[
          ...momoRows("MoMo collection", collection),
          ...momoRows("MoMo payout", payout),
          ...(order.invoice ? ([["Sell invoice hash", order.invoice.paymentHash]] as [string, string][]) : []),
          ...(lnPayment
            ? ([
                ["Lightning payout", `${formatNumber(lnPayment.amountSats)} sats · ${lnPayment.status} · ${lnPayment.attempts} attempt(s)`],
                ["Payout hash", lnPayment.paymentHash],
                ...(lnPayment.lastError ? [["Last error", lnPayment.lastError]] : []),
              ] as [string, string][])
            : []),
          ...(order.preimage ? ([["Preimage", order.preimage]] as [string, string][]) : []),
        ]}
        empty="No payment has started yet."
      />
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-heading text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Facts({ rows, empty }: { rows: [string, string][]; empty?: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[11rem_1fr]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-mono break-all">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
