import { integer, pgTable, uuid } from "drizzle-orm/pg-core";
import { amount, createdAt, timestamptz } from "./columns";
import { sideEnum } from "./enums";

/** Immutable once created; `usedAt` is set atomically when an order claims it. */
export const quotes = pgTable("quotes", {
  id: uuid().primaryKey(),
  side: sideEnum().notNull(),
  amountUgx: amount().notNull(),
  amountSats: amount().notNull(),
  rateUgxPerBtc: amount().notNull(),
  feeBps: integer().notNull(),
  feeUgx: amount().notNull(),
  /** UGX on buy, sats on sell. */
  youPay: amount().notNull(),
  /** Sats on buy, UGX on sell. */
  youReceive: amount().notNull(),
  createdAt: createdAt(),
  expiresAt: timestamptz().notNull(),
  usedAt: timestamptz(),
});
