"use client";

import { useEffect, useState } from "react";

const secondsUntil = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000));

/** Seconds remaining until `iso`, ticking once a second; stops at 0. */
export function useCountdown(iso: string | undefined) {
  const [seconds, setSeconds] = useState(() => (iso ? secondsUntil(iso) : 0));

  useEffect(() => {
    if (!iso) return;
    const id = setInterval(() => setSeconds(secondsUntil(iso)), 1000);
    return () => clearInterval(id);
  }, [iso]);

  return seconds;
}

export const formatCountdown = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
