import { index, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, timestamptz } from "./columns";
import { networkEnum, orderStatusEnum, sideEnum } from "./enums";
import { quotes } from "./quotes";

export const orders = pgTable(
  "orders",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Public reference, e.g. MOTC-7KQ2X9. */
    ref: text().notNull().unique(),
    quoteId: uuid()
      .notNull()
      .unique()
      .references(() => quotes.id),
    side: sideEnum().notNull(),
    status: orderStatusEnum().notNull(),
    network: networkEnum().notNull(),
    /** AES-GCM ciphertext; never store the plain number. */
    msisdnEnc: text().notNull(),
    /** HMAC for lookups (limits, support search) without decrypting. */
    msisdnHash: text().notNull(),
    lightningAddress: text(),
    preimage: text(),
    idempotencyKey: text().unique(),
    /** Optimistic locking: every update must match, then increments. */
    version: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [index().on(t.msisdnHash), index().on(t.status)],
);
