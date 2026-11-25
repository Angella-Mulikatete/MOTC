import { bigserial, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { timestamptz } from "./columns";
import { orderStatusEnum } from "./enums";
import { orders } from "./orders";

/** Append-only audit trail of every status transition. */
export const orderEvents = pgTable(
  "order_events",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id),
    fromStatus: orderStatusEnum().notNull(),
    toStatus: orderStatusEnum().notNull(),
    actor: text().notNull().default("system"),
    reason: text(),
    at: timestamptz().notNull(),
  },
  (t) => [index().on(t.orderId, t.at)],
);
