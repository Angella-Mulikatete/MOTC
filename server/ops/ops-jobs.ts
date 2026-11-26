export const OPS_QUEUE = "ops";

/** Desk-wide jobs that run on a schedule rather than per order. */
export type OpsJob = { name: "treasury-check" } | { name: "breaker-check" } | { name: "reconcile"; windowHours: number };

export interface OpsSchedule {
  /** Stable scheduler id: re-registering on every worker start updates it in place. */
  id: string;
  repeat: { every: number } | { pattern: string; tz: string };
  job: OpsJob;
}

/** Flow doc, "Worker jobs" and money controls: treasury and the failure breaker every minute; reconcile every 5 min plus a nightly deep pass. */
export const OPS_SCHEDULES: readonly OpsSchedule[] = [
  { id: "treasury-check", repeat: { every: 60_000 }, job: { name: "treasury-check" } },
  { id: "breaker-check", repeat: { every: 60_000 }, job: { name: "breaker-check" } },
  { id: "reconcile", repeat: { every: 5 * 60_000 }, job: { name: "reconcile", windowHours: 24 } },
  { id: "reconcile-nightly", repeat: { pattern: "0 2 * * *", tz: "Africa/Kampala" }, job: { name: "reconcile", windowHours: 7 * 24 } },
];
