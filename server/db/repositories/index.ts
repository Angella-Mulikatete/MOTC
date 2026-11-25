import { env } from "@/server/env";
import { MsisdnCipher } from "@/server/lib/msisdn-cipher";
import { singleton } from "@/server/lib/singleton";
import { InMemoryOrderRepository, type OrderRepository } from "@/server/orders/order-repository";
import { InMemoryQuoteRepository, type QuoteRepository } from "@/server/quotes/quote-repository";
import { InMemorySupportRepository, type SupportRepository } from "@/server/support/support-repository";
import { getDb } from "../client";
import { DrizzleOrderRepository } from "./drizzle-order-repository";
import { DrizzleQuoteRepository } from "./drizzle-quote-repository";
import { DrizzleSupportRepository } from "./drizzle-support-repository";

export interface Repositories {
  quotes: QuoteRepository;
  orders: OrderRepository;
  support: SupportRepository;
}

/** Abstract factory: Postgres when DATABASE_URL is set, in-memory otherwise (tests, quick dev). */
export function createRepositories(): Repositories {
  const { DATABASE_URL, MSISDN_ENCRYPTION_KEY } = env();
  if (!DATABASE_URL) {
    return { quotes: new InMemoryQuoteRepository(), orders: new InMemoryOrderRepository(), support: new InMemorySupportRepository() };
  }
  const db = getDb(DATABASE_URL);
  return {
    quotes: new DrizzleQuoteRepository(db),
    orders: new DrizzleOrderRepository(db, new MsisdnCipher(MSISDN_ENCRYPTION_KEY!)),
    support: new DrizzleSupportRepository(db),
  };
}

export const getRepositories = () => singleton("repositories", createRepositories);
