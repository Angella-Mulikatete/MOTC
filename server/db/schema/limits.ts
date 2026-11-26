import { pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { amount, timestamptz } from "./columns";
import { sideEnum } from "./enums";

/**
 * Trading limits (flow doc: limits). `scope` is "global" for a side's defaults, or a
 * phone number's HMAC for a per-number override, whose null columns inherit the global value.
 */
export const limits = pgTable(
  "limits",
  {
    id: uuid().primaryKey().defaultRandom(),
    scope: text().notNull(),
    side: sideEnum().notNull(),
    minUgx: amount(),
    maxUgx: amount(),
    dailyMaxUgx: amount(),
    monthlyMaxUgx: amount(),
    /** Global rows only: desk-wide payouts per hour on this side. */
    hourlyPayoutMaxUgx: amount(),
    /** Overrides only: shown in the console (the full number is never stored here). */
    msisdnMasked: text(),
    reason: text().notNull(),
    updatedBy: text().notNull(),
    updatedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [unique().on(t.scope, t.side)],
);
