import { index, jsonb, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { timestamptz } from "./columns";

export const webhookProviderEnum = pgEnum("webhook_provider", ["mtn", "airtel", "blink"]);

/**
 * Raw provider webhooks, stored before anything acts on them. The unique
 * (provider, event_id) makes redelivered events no-ops.
 */
export const providerEvents = pgTable(
  "provider_events",
  {
    id: uuid().primaryKey().defaultRandom(),
    provider: webhookProviderEnum().notNull(),
    eventId: text().notNull(),
    payload: jsonb().notNull(),
    /** The order this event refers to, once resolved. */
    orderRef: text(),
    receivedAt: timestamptz().notNull().defaultNow(),
    processedAt: timestamptz(),
  },
  (t) => [unique().on(t.provider, t.eventId), index().on(t.orderRef)],
);
