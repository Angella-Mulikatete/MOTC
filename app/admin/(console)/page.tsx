import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Input } from "@/components/ui/input";
import { AdminStatus, kampalaTime } from "@/features/admin/components/admin-status";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminQueries, ORDER_VIEWS, STUCK_AFTER_MS, type OrderView } from "@/server/admin/admin-queries";
import { requireAdmin } from "@/server/admin/current-admin";

export const metadata: Metadata = { title: "Orders" };

const VIEW_LABEL: Record<OrderView, string> = {
  review: "Needs review",
  stuck: `Stuck (> ${STUCK_AFTER_MS / 60_000} min)`,
  all: "All",
};

export default function OrdersPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading orders…</p>}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await requireAdmin();
  const params = await searchParams;
  const view = (ORDER_VIEWS as readonly string[]).includes(String(params.view)) ? (params.view as OrderView) : "review";
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const orders = await adminQueries.listOrders(view, q || undefined);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-heading text-3xl font-bold">Orders</h1>
        <form className="flex gap-2" role="search">
          <input type="hidden" name="view" value={view} />
          <Input name="q" defaultValue={q} placeholder="Search reference" aria-label="Search by order reference" className="h-10 w-56 rounded-xl border-input bg-background font-mono dark:bg-background" />
        </form>
      </div>
      <nav aria-label="Order views" className="flex flex-wrap gap-2">
        {ORDER_VIEWS.map((v) => (
          <Link
            key={v}
            href={{ pathname: "/admin", query: { view: v, ...(q && { q }) } }}
            aria-current={v === view ? "page" : undefined}
            className={cn("rounded-full border px-4 py-2 text-sm font-semibold", v === view ? "border-foreground bg-foreground text-background" : "border-input text-fg-3")}
          >
            {VIEW_LABEL[v]}
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card px-6 py-10 text-center text-muted-foreground">
          {view === "review" ? "Nothing needs review." : view === "stuck" ? "No stuck orders." : "No orders match."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-subtle text-left text-xs tracking-wider text-muted-foreground uppercase">
              <tr>
                {["Reference", "Side", "Status", "Value (UGX)", "Sats", "Network", "Last change"].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.ref} className="border-t border-line">
                  <td className="px-4 py-3 font-mono">
                    <Link href={`/admin/orders/${o.ref}`} className="font-semibold text-brand-text hover:underline">
                      {o.ref}
                    </Link>
                  </td>
                  <td className="px-4 py-3 capitalize">{o.side}</td>
                  <td className="px-4 py-3"><AdminStatus status={o.status} /></td>
                  <td className="px-4 py-3 font-mono tabular-nums">{formatNumber(o.valueUgx)}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{formatNumber(o.sats)}</td>
                  <td className="px-4 py-3 uppercase">{o.network}</td>
                  <td className="px-4 py-3 text-muted-foreground">{kampalaTime(o.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
