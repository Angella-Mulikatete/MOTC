"use client";

import { useQuery } from "@tanstack/react-query";
import { ratesResponseSchema } from "./rates.schema";

const REFETCH_MS = 15_000;

async function fetchRates() {
  const res = await fetch("/api/rates", { cache: "no-store" });
  if (!res.ok) throw new Error(`Rates request failed (${res.status})`);
  return ratesResponseSchema.parse(await res.json());
}

/** Live BTC/UGX rate; every subscriber shares one cached query. */
export function useRates() {
  return useQuery({
    queryKey: ["rates"],
    queryFn: fetchRates,
    refetchInterval: REFETCH_MS,
    staleTime: REFETCH_MS,
  });
}
