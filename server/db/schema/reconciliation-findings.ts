import { sql } from "drizzle-orm";
import { index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sideEnum } from "./enums";
import { timestamptz } from "./columns";

/**
 * Mismatches the reconcile job found between our orders and the providers' records.
 * At most one open finding per (order, kind): a repeat sighting only bumps last_seen_at.
 */
export const reconciliationFindings = pgTable(
  "reconciliation_findings",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderRef: text().notNull(),
    side: sideEnum().notNull(),
    kind: text().notNull(),
    detail: text().notNull(),
    foundAt: timestamptz().notNull().defaultNow(),
    lastSeenAt: timestamptz().notNull().defaultNow(),
    resolvedAt: timestamptz(),
    resolvedBy: text(),
    resolution: text(),
  },
  (t) => [
    uniqueIndex("reconciliation_findings_open_unique").on(t.orderRef, t.kind).where(sql`${t.resolvedAt} is null`),
    index().on(t.orderRef),
  ],
);
