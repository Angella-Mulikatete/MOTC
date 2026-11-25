import type { StoredSupportMessage, SupportRepository } from "@/server/support/support-repository";
import type { Db } from "../client";
import { supportMessages } from "../schema";

export class DrizzleSupportRepository implements SupportRepository {
  constructor(private readonly db: Db) {}

  async insert(m: StoredSupportMessage) {
    await this.db.insert(supportMessages).values({
      id: m.id,
      name: m.name,
      orderRef: m.orderRef || null,
      message: m.message,
      status: m.status,
      createdAt: new Date(m.createdAt),
    });
  }
}
