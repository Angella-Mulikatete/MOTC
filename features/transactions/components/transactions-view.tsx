"use client";

import { useMemo, useState } from "react";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { preferencesStore } from "@/features/preferences/preferences.store";
import { useIsClient } from "@/hooks/use-is-client";
import { usePersistentStore } from "@/hooks/use-persistent-store";
import { useTransactions } from "../hooks/use-transactions";
import { computeStats, filterRows, type SideFilter } from "../transactions.model";
import { EmptyState } from "./empty-state";
import { HideAmountsToggle } from "./hide-amounts-toggle";
import { OrderRow } from "./order-row";
import { StatsCard } from "./stats-card";

const filters: { value: SideFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "buy", label: "Buys" },
  { value: "sell", label: "Sells" },
];

export function TransactionsView() {
  const isClient = useIsClient();
  const [{ hideAmounts }] = usePersistentStore(preferencesStore);
  const [filter, setFilter] = useState<SideFilter>("all");
  const { rows, isLoading, error } = useTransactions();

  const stats = useMemo(() => computeStats(rows), [rows]);
  const visible = useMemo(() => filterRows(rows, filter), [rows, filter]);

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-[26px] font-bold tracking-[-0.01em] md:text-[clamp(2.2rem,4vw,3rem)]">My orders</h1>
          <p className="text-sm text-muted-foreground md:text-[17px]">Saved on this device.</p>
        </div>
        <HideAmountsToggle />
      </div>

      {/* localStorage is client-only: hold the skeleton until hydration so the empty state never flashes. */}
      {!isClient || isLoading ? (
        <ListSkeleton />
      ) : (
        <>
          <StatsCard stats={stats} hidden={hideAmounts} />
          <SegmentedControl variant="chips" aria-label="Filter orders" value={filter} onValueChange={setFilter} options={filters} />
          {error && (
            <p role="alert" className="rounded-xl border border-danger-line bg-danger-bg px-4 py-3 text-sm text-destructive">
              Couldn’t refresh order details: {error.message}
            </p>
          )}
          {visible.length === 0 ? (
            <EmptyState filtered={rows.length > 0} />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {visible.map((row) => (
                <li key={row.saved.ref}>
                  <OrderRow row={row} hidden={hideAmounts} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading orders" className="flex animate-pulse flex-col gap-5">
      <div className="h-24 rounded-[18px] bg-muted" />
      <div className="h-11 w-56 rounded-full bg-muted" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 rounded-2xl bg-muted" />
      ))}
    </div>
  );
}
