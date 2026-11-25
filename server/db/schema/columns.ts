import { bigint, timestamp } from "drizzle-orm/pg-core";

/** Whole UGX or sats. bigint in Postgres; JS number is safe for every amount we handle. */
export const amount = () => bigint({ mode: "number" });

export const timestamptz = () => timestamp({ withTimezone: true, mode: "date" });

export const createdAt = () => timestamptz().notNull().defaultNow();
