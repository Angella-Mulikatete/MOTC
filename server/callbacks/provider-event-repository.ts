export type CallbackProvider = "mtn" | "airtel" | "blink";

export interface ProviderEvent {
  provider: CallbackProvider;
  /** The provider's own id for this delivery (or a stable digest of it). */
  eventId: string;
  payload: unknown;
  orderRef?: string;
  receivedAt: string;
  processedAt?: string;
}

/** Raw provider callbacks (doc table: provider_events). */
export interface ProviderEventRepository {
  /** Stores the event; false if this (provider, eventId) was already received. */
  record(event: Omit<ProviderEvent, "receivedAt" | "processedAt">): Promise<boolean>;
  markProcessed(provider: CallbackProvider, eventId: string): Promise<void>;
  /** Newest first, for the ops console. */
  listForOrder(orderRef: string): Promise<ProviderEvent[]>;
}

export class InMemoryProviderEventRepository implements ProviderEventRepository {
  readonly events = new Map<string, ProviderEvent>();
  private key = (provider: string, eventId: string) => `${provider}:${eventId}`;

  async record(event: Omit<ProviderEvent, "receivedAt" | "processedAt">) {
    const key = this.key(event.provider, event.eventId);
    if (this.events.has(key)) return false;
    this.events.set(key, { ...event, receivedAt: new Date().toISOString() });
    return true;
  }

  async markProcessed(provider: CallbackProvider, eventId: string) {
    const event = this.events.get(this.key(provider, eventId));
    if (event) event.processedAt = new Date().toISOString();
  }

  async listForOrder(orderRef: string) {
    return [...this.events.values()].filter((e) => e.orderRef === orderRef).reverse();
  }
}
