import { pgEnum } from "drizzle-orm/pg-core";
import { ORDER_STATUSES } from "@/core/orders";
import { NETWORKS, SIDES } from "@/core/trade/types";

// Enum values come from the domain, so DB and code can't drift apart.
export const sideEnum = pgEnum("side", SIDES);
export const networkEnum = pgEnum("network", NETWORKS);
export const orderStatusEnum = pgEnum("order_status", ORDER_STATUSES);
export const supportStatusEnum = pgEnum("support_status", ["new", "resolved"]);
