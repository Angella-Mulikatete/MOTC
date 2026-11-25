"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { isTerminal } from "@/core/orders";
import { publicOrder } from "../order.contract";
import { fetchOrder, orderQueryKey, orderStreamUrl } from "../orders.api";

const POLL_MS = 3_000;

/** Order status kept live over SSE, falling back to polling if the stream drops. */
export function useOrder(ref: string) {
  const queryClient = useQueryClient();
  const [streamDown, setStreamDown] = useState(false);

  const query = useQuery({
    queryKey: orderQueryKey(ref),
    queryFn: () => fetchOrder(ref),
    retry: (count, error) => count < 2 && !("status" in error && error.status === 404),
    refetchInterval: (q) => (streamDown && q.state.data && !isTerminal(q.state.data.status) ? POLL_MS : false),
  });

  const isFinal = query.data ? isTerminal(query.data.status) : false;

  useEffect(() => {
    if (isFinal) return;
    const source = new EventSource(orderStreamUrl(ref));
    source.onopen = () => setStreamDown(false);
    source.onmessage = (event) => {
      const parsed = publicOrder.safeParse(JSON.parse(event.data));
      if (parsed.success) queryClient.setQueryData(orderQueryKey(ref), parsed.data);
    };
    source.onerror = () => setStreamDown(true);
    return () => source.close();
  }, [ref, isFinal, queryClient]);

  return query;
}
