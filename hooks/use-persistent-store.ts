"use client";

import { useSyncExternalStore } from "react";
import type { PersistentStore } from "@/lib/persistent-store";

/** Subscribes a component to a persistent store; returns [value, set]. */
export function usePersistentStore<T>(store: PersistentStore<T>) {
  const value = useSyncExternalStore(store.subscribe, store.get, store.getServerSnapshot);
  return [value, store.set] as const;
}
