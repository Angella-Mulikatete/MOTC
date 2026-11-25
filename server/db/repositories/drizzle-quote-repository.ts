import { and, eq, isNull } from "drizzle-orm";
import type { Quote } from "@/core/orders";
import type { QuoteRepository } from "@/server/quotes/quote-repository";
import type { Db } from "../client";
import { quoteFromRow, quoteToRow } from "../mappers";
import { quotes } from "../schema";

export class DrizzleQuoteRepository implements QuoteRepository {
  constructor(private readonly db: Db) {}

  async save(quote: Quote) {
    await this.db.insert(quotes).values(quoteToRow(quote));
  }

  async find(id: string) {
    const [row] = await this.db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    return row && quoteFromRow(row);
  }

  /** Single atomic UPDATE: only one caller can ever flip used_at. */
  async claim(id: string) {
    const claimed = await this.db
      .update(quotes)
      .set({ usedAt: new Date() })
      .where(and(eq(quotes.id, id), isNull(quotes.usedAt)))
      .returning({ id: quotes.id });
    return claimed.length === 1;
  }
}
