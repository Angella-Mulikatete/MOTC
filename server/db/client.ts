import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { singleton } from "@/server/lib/singleton";
import * as schema from "./schema";

export function createDb(url: string) {
  const client = postgres(url, { max: 10 });
  return { db: drizzle({ client, schema, casing: "snake_case" }), client };
}

export type Db = ReturnType<typeof createDb>["db"];

/** One pool per process (survives dev hot reloads). Connects lazily on first query. */
export const getDb = (url: string): Db => singleton(`db:${url}`, () => createDb(url)).db;
