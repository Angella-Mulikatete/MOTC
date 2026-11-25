import { and, desc, eq } from "drizzle-orm";
import type { CallbackProvider, ProviderEvent, ProviderEventRepository } from "@/server/callbacks/provider-event-repository";
import type { Db } from "../client";
import { providerEvents } from "../schema";

export class DrizzleProviderEventRepository implements ProviderEventRepository {
  constructor(private readonly db: Db) {}

  /** INSERT … ON CONFLICT DO NOTHING: the unique (provider, event_id) makes redeliveries no-ops. */
  async record(event: Omit<ProviderEvent, "receivedAt" | "processedAt">) {
    const inserted = await this.db
      .insert(providerEvents)
      .values({ provider: event.provider, eventId: event.eventId, payload: event.payload, orderRef: event.orderRef })
      .onConflictDoNothing()
      .returning({ id: providerEvents.id });
    return inserted.length === 1;
  }

  async markProcessed(provider: CallbackProvider, eventId: string) {
    await this.db
      .update(providerEvents)
      .set({ processedAt: new Date() })
      .where(and(eq(providerEvents.provider, provider), eq(providerEvents.eventId, eventId)));
  }

  async listForOrder(orderRef: string) {
    const rows = await this.db.select().from(providerEvents).where(eq(providerEvents.orderRef, orderRef)).orderBy(desc(providerEvents.receivedAt));
    return rows.map((r) => ({
      provider: r.provider,
      eventId: r.eventId,
      payload: r.payload,
      orderRef: r.orderRef ?? undefined,
      receivedAt: r.receivedAt.toISOString(),
      processedAt: r.processedAt?.toISOString(),
    }));
  }
}
