import { index, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { amount, createdAt, timestamptz } from "./columns";
import { networkEnum } from "./enums";
import { orders } from "./orders";

export const momoDirectionEnum = pgEnum("momo_direction", ["collect", "payout"]);
export const momoStatusEnum = pgEnum("momo_status", ["PENDING", "SUCCESSFUL", "FAILED"]);

/** One row per mobile money request; the provider ref is deterministic, so retries reuse the row. */
export const momoTransactions = pgTable(
  "momo_transactions",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id),
    direction: momoDirectionEnum().notNull(),
    network: networkEnum().notNull(),
    providerRef: text().notNull().unique(),
    amountUgx: amount().notNull(),
    status: momoStatusEnum().notNull().default("PENDING"),
    /** The network's own transaction id, for reconciliation. */
    providerTxId: text(),
    reason: text(),
    createdAt: createdAt(),
    updatedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [index().on(t.orderId)],
);
