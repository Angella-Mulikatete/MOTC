import type { Order } from "@/core/orders";
import { env } from "@/server/env";
import { randomHex } from "@/server/lib/random";
import { providerConfig } from "@/server/providers";
import type { JobScheduler } from "./job-scheduler";
import type { ChainedStep } from "./order-jobs";

// Stands in for provider confirmations until real sandboxes are wired in.
const SCRIPTS: Record<Order["side"], ChainedStep[]> = {
  buy: [
    { afterMs: 6_000, to: "FUNDED", reason: "MoMo collection confirmed (simulated)" },
    { afterMs: 2_000, to: "PAYING_OUT", reason: "Paying Lightning address (simulated)" },
    { afterMs: 3_000, to: "COMPLETED", reason: "Lightning payment settled (simulated)" },
  ],
  sell: [
    { afterMs: 15_000, to: "FUNDED", reason: "Invoice paid (simulated)" },
    { afterMs: 2_000, to: "PAYING_OUT", reason: "Sending MoMo disbursement (simulated)" },
    { afterMs: 3_000, to: "COMPLETED", reason: "Disbursement confirmed (simulated)" },
  ],
};

/**
 * The simulator only makes sense with mock providers: explicit MOTC_SIMULATE_PAYMENTS wins,
 * otherwise it is on outside production when both payment providers are mocks.
 */
export function isSimulationEnabled() {
  const { MOTC_SIMULATE_PAYMENTS, NODE_ENV } = env();
  if (MOTC_SIMULATE_PAYMENTS) return MOTC_SIMULATE_PAYMENTS === "true";
  const { LIGHTNING_PROVIDER, MTN_PROVIDER, AIRTEL_PROVIDER } = providerConfig();
  return NODE_ENV !== "production" && LIGHTNING_PROVIDER === "mock" && MTN_PROVIDER === "mock" && AIRTEL_PROVIDER === "mock";
}

/** Queues the first step; the job handler schedules each next step once the previous one commits. */
export async function scheduleSimulation(scheduler: JobScheduler, order: Order) {
  const steps = SCRIPTS[order.side].map((s) =>
    s.to === "COMPLETED" && order.side === "buy" ? { ...s, patch: { preimage: randomHex(32) } } : s,
  );
  const [{ afterMs, ...first }, ...then] = steps;
  await scheduler.schedule({ name: "advance-order", ref: order.ref, ...first, then }, afterMs);
}
