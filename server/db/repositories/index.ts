import { env } from "@/server/env";
import { MsisdnCipher } from "@/server/lib/msisdn-cipher";
import { singleton } from "@/server/lib/singleton";
import { InMemoryAdminUserRepository, type AdminUserRepository } from "@/server/admin/admin-user-repository";
import { InMemorySettingsRepository, type SettingsRepository } from "@/server/admin/settings-repository";
import { InMemoryProviderEventRepository, type ProviderEventRepository } from "@/server/callbacks/provider-event-repository";
import { InMemoryOrderRepository, type OrderRepository } from "@/server/orders/order-repository";
import { InMemoryPaymentRecordRepository, type PaymentRecordRepository } from "@/server/payments/payment-records";
import { InMemoryQuoteRepository, type QuoteRepository } from "@/server/quotes/quote-repository";
import { InMemoryFindingRepository, type FindingRepository } from "@/server/reconciliation/finding-repository";
import { InMemorySupportRepository, type SupportRepository } from "@/server/support/support-repository";
import { getDb } from "../client";
import { DrizzleAdminUserRepository, DrizzleSettingsRepository } from "./drizzle-admin-repositories";
import { DrizzleFindingRepository } from "./drizzle-finding-repository";
import { DrizzleOrderRepository } from "./drizzle-order-repository";
import { DrizzlePaymentRecordRepository } from "./drizzle-payment-record-repository";
import { DrizzleProviderEventRepository } from "./drizzle-provider-event-repository";
import { DrizzleQuoteRepository } from "./drizzle-quote-repository";
import { DrizzleSupportRepository } from "./drizzle-support-repository";

export interface Repositories {
  quotes: QuoteRepository;
  orders: OrderRepository;
  support: SupportRepository;
  payments: PaymentRecordRepository;
  events: ProviderEventRepository;
  admins: AdminUserRepository;
  settings: SettingsRepository;
  findings: FindingRepository;
}

/** Abstract factory: Postgres when DATABASE_URL is set, in-memory otherwise (tests, quick dev). */
export function createRepositories(): Repositories {
  const { DATABASE_URL, MSISDN_ENCRYPTION_KEY } = env();
  if (!DATABASE_URL) {
    return {
      quotes: new InMemoryQuoteRepository(),
      orders: new InMemoryOrderRepository(),
      support: new InMemorySupportRepository(),
      payments: new InMemoryPaymentRecordRepository(),
      events: new InMemoryProviderEventRepository(),
      admins: new InMemoryAdminUserRepository(),
      settings: new InMemorySettingsRepository(),
      findings: new InMemoryFindingRepository(),
    };
  }
  const db = getDb(DATABASE_URL);
  return {
    quotes: new DrizzleQuoteRepository(db),
    orders: new DrizzleOrderRepository(db, new MsisdnCipher(MSISDN_ENCRYPTION_KEY!)),
    support: new DrizzleSupportRepository(db),
    payments: new DrizzlePaymentRecordRepository(db),
    events: new DrizzleProviderEventRepository(db),
    admins: new DrizzleAdminUserRepository(db),
    settings: new DrizzleSettingsRepository(db),
    findings: new DrizzleFindingRepository(db),
  };
}

export const getRepositories = () => singleton("repositories", createRepositories);
