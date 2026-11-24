"use client";

import { useCallback, useState } from "react";

/** Index-based stepper clamped to [0, count - 1]. */
export function useStepper(count: number) {
  const [index, setIndex] = useState(0);
  const last = Math.max(0, count - 1);
  const clamp = useCallback((i: number) => Math.min(last, Math.max(0, i)), [last]);

  return {
    index,
    isFirst: index === 0,
    isLast: index === last,
    progress: count ? (index + 1) / count : 0,
    goTo: useCallback((i: number) => setIndex(clamp(i)), [clamp]),
    next: useCallback(() => setIndex((i) => clamp(i + 1)), [clamp]),
    prev: useCallback(() => setIndex((i) => clamp(i - 1)), [clamp]),
    reset: useCallback(() => setIndex(0), []),
  };
}
