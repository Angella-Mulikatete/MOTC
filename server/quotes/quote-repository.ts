import type { Quote } from "@/core/orders";

export interface QuoteRepository {
  save(quote: Quote): Promise<void>;
  find(id: string): Promise<Quote | undefined>;
  /** Atomically marks a quote used; false if it was already used. */
  claim(id: string): Promise<boolean>;
}

export class InMemoryQuoteRepository implements QuoteRepository {
  private quotes = new Map<string, Quote>();
  private used = new Set<string>();

  async save(quote: Quote) {
    this.quotes.set(quote.id, quote);
  }

  async find(id: string) {
    return this.quotes.get(id);
  }

  async claim(id: string) {
    if (this.used.has(id)) return false;
    this.used.add(id);
    return true;
  }
}
