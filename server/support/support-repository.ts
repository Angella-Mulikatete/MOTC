import type { SupportMessage } from "@/features/support/support.contract";

export interface StoredSupportMessage extends SupportMessage {
  id: string;
  status: "new" | "resolved";
  createdAt: string;
}

/** Persistence port for the support inbox (doc table: support_messages). */
export interface SupportRepository {
  insert(message: StoredSupportMessage): Promise<void>;
}

export class InMemorySupportRepository implements SupportRepository {
  readonly messages: StoredSupportMessage[] = [];

  async insert(message: StoredSupportMessage) {
    this.messages.push(message);
  }
}
