"use client";

import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { applyTheme, resolveTheme, type ThemePreference } from "@/lib/theme/theme";
import { themeStore } from "@/lib/theme/theme-store";

export function useTheme() {
  const preference = useSyncExternalStore(
    themeStore.subscribe,
    themeStore.getSnapshot,
    themeStore.getServerSnapshot,
  );

  // Re-apply after React's dev remount clears <html> attributes (no-op in prod).
  useLayoutEffect(() => {
    applyTheme(resolveTheme(preference));
  }, [preference]);

  const setTheme = useCallback((next: ThemePreference) => themeStore.set(next), []);
  // Server snapshot is never "system", so this never touches window during SSR.
  const resolved = resolveTheme(preference);

  return { preference, resolved, setTheme } as const;
}
