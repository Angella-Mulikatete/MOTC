import { integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { amount, createdAt, timestamptz } from "./columns";
import { orders } from "./orders";

export const lnPaymentStatusEnum = pgEnum("ln_payment_status", ["PENDING", "SUCCEEDED", "FAILED"]);

/**
 * Buy orders: the Lightning payout. The invoice is stored before paying, so a
 * retry pays the same invoice (which the provider dedupes) instead of a new one.
 */
export const lnPayments = pgTable("ln_payments", {
  id: uuid().primaryKey().defaultRandom(),
  orderId: uuid()
    .notNull()
    .unique()
    .references(() => orders.id),
  bolt11: text().notNull(),
  paymentHash: text().notNull().unique(),
  amountSats: amount().notNull(),
  feeSats: amount(),
  preimage: text(),
  status: lnPaymentStatusEnum().notNull().default("PENDING"),
  attempts: integer().notNull().default(0),
  lastError: text(),
  createdAt: createdAt(),
  updatedAt: timestamptz().notNull().defaultNow(),
});
