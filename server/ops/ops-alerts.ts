/** Something ops should know about (low float, auto-pause, reconciliation mismatch). */
export interface OpsAlert {
  level: "info" | "warning" | "critical";
  source: "treasury" | "reconcile" | "breaker";
  message: string;
}

/**
 * Observer port for ops alerts. Today alerts go to the worker log (and the console shows
 * the state behind them); a Telegram or Slack notifier can implement this later.
 */
export interface OpsAlerts {
  notify(alert: OpsAlert): Promise<void>;
}

export class LogAlerts implements OpsAlerts {
  constructor(private readonly log: (line: string) => void = console.warn) {}

  async notify({ level, source, message }: OpsAlert) {
    this.log(`[ops:${source}] ${level.toUpperCase()} ${message}`);
  }
}

/** Collects alerts in memory (tests). */
export class RecordingAlerts implements OpsAlerts {
  readonly alerts: OpsAlert[] = [];

  async notify(alert: OpsAlert) {
    this.alerts.push(alert);
  }
}
