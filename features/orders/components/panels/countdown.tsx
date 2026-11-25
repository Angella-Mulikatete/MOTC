"use client";

import { Clock } from "lucide-react";
import { formatCountdown, useCountdown } from "@/hooks/use-countdown";

export function Countdown({ until, label }: { until: string; label: string }) {
  const seconds = useCountdown(until);

  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Clock aria-hidden="true" className="size-4" />
      {label}
      <span className="font-mono font-semibold text-strong" role="timer">
        {formatCountdown(seconds)}
      </span>
    </p>
  );
}
