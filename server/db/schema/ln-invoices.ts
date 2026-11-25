import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { amount, createdAt, timestamptz } from "./columns";
import { orders } from "./orders";

/** Sell orders: the Lightning invoice the user pays. Webhooks match on paymentHash, never amount. */
export const lnInvoices = pgTable("ln_invoices", {
  id: uuid().primaryKey().defaultRandom(),
  orderId: uuid()
    .notNull()
    .unique()
    .references(() => orders.id),
  bolt11: text().notNull(),
  paymentHash: text().notNull().unique(),
  amountSats: amount().notNull(),
  expiresAt: timestamptz().notNull(),
  settledAt: timestamptz(),
  createdAt: createdAt(),
});
