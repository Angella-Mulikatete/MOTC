import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt } from "./columns";
import { supportStatusEnum } from "./enums";

export const supportMessages = pgTable("support_messages", {
  id: uuid().primaryKey(),
  name: text().notNull(),
  orderRef: text(),
  message: text().notNull(),
  status: supportStatusEnum().notNull().default("new"),
  createdAt: createdAt(),
});
