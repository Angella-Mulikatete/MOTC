"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { isTerminal } from "@/core/orders";
import { orderHistoryStore } from "@/features/orders/order-history";
import { fetchOrders } from "@/features/orders/orders.api";
import { usePersistentStore } from "@/hooks/use-persistent-store";
import { joinRows } from "../transactions.model";

const ACTIVE_POLL_MS = 5_000;

/** Saved references joined with live details; polls while any order is still moving. */
export function useTransactions() {
  const [saved] = usePersistentStore(orderHistoryStore);
  const refs = useMemo(() => saved.map((s) => s.ref), [saved]);

  const query = useQuery({
    queryKey: ["orders", refs],
    queryFn: () => fetchOrders(refs),
    enabled: refs.length > 0,
    refetchInterval: (q) => (q.state.data?.some((o) => !isTerminal(o.status)) ? ACTIVE_POLL_MS : false),
  });

  const rows = useMemo(() => joinRows(saved, query.data), [saved, query.data]);
  return { rows, isLoading: refs.length > 0 && query.isPending, error: query.error };
}
