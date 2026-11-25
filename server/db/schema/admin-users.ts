import { boolean, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, timestamptz } from "./columns";

export const adminRoleEnum = pgEnum("admin_role", ["viewer", "operator"]);

/** Ops console accounts: email + password (scrypt) + TOTP (secret encrypted at rest). */
export const adminUsers = pgTable("admin_users", {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  name: text().notNull(),
  role: adminRoleEnum().notNull(),
  passwordHash: text().notNull(),
  totpSecretEnc: text().notNull(),
  active: boolean().notNull().default(true),
  failedLogins: integer().notNull().default(0),
  lockedUntil: timestamptz(),
  lastLoginAt: timestamptz(),
  createdAt: createdAt(),
});
