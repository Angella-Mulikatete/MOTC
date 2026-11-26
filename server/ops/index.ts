import { NETWORKS } from "@/core/trade/types";
import { STUCK_AFTER_MS } from "@/server/admin/admin-queries";
import { getRepositories } from "@/server/db/repositories";
import { singleton } from "@/server/lib/singleton";
import { orderService } from "@/server/orders";
import { getLightningProvider, getMobileMoneyProvider, providerConfig } from "@/server/providers";
import { Reconciler } from "@/server/reconciliation/reconciler";
import { TreasuryService } from "@/server/treasury/treasury-service";
import { createOpsJobHandler } from "./ops-job-handler";
import { LogAlerts, type OpsAlerts } from "./ops-alerts";

// Composition root for the scheduled ops jobs (run by the worker).

export const opsAlerts: OpsAlerts = singleton("ops-alerts", () => new LogAlerts());

export const treasuryService = singleton("treasury", () => {
  const c = providerConfig();
  return new TreasuryService({
    lightning: getLightningProvider(),
    momo: getMobileMoneyProvider,
    networks: NETWORKS,
    settings: getRepositories().settings,
    alerts: opsAlerts,
    thresholds: { minLightningSats: c.TREASURY_MIN_LIGHTNING_SATS, minMomoUgx: c.TREASURY_MIN_MOMO_UGX },
  });
});

export const reconciler = singleton("reconciler", () => {
  const repos = getRepositories();
  return new Reconciler({
    orders: repos.orders,
    service: orderService,
    records: repos.payments,
    lightning: getLightningProvider(),
    momo: getMobileMoneyProvider,
    findings: repos.findings,
    settings: repos.settings,
    alerts: opsAlerts,
    pauseAfter: providerConfig().RECONCILE_PAUSE_AFTER,
    staleAfterMs: STUCK_AFTER_MS,
  });
});

export const handleOpsJob = createOpsJobHandler({ treasury: treasuryService, reconciler });
