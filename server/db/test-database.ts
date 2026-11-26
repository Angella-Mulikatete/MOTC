import { sql } from "drizzle-orm";
import { createDb, type Db } from "./client";

export const testDatabaseUrl = process.env.TEST_DATABASE_URL;

let shared: ReturnType<typeof createDb> | undefined;

/** One pool for the whole integration test file. */
export const testDb = (): Db => (shared ??= createDb(testDatabaseUrl!)).db;

export const closeTestDb = async () => {
  await shared?.client.end();
  shared = undefined;
};

export async function resetTestDb(db: Db) {
  await db.execute(sql`TRUNCATE limits, reconciliation_findings, provider_events, admin_users, app_settings, momo_transactions, ln_payments, order_events, ln_invoices, orders, quotes, support_messages RESTART IDENTITY CASCADE`);
}
