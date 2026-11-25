import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "@/server/db/client";

/** Brings the integration test database up to the latest migration before any test runs. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  const { db, client } = createDb(url);
  try {
    await migrate(db, { migrationsFolder: "./server/db/migrations" });
  } finally {
    await client.end();
  }
}
