import type { SupportMessage } from "@/features/support/support.contract";
import { singleton } from "@/server/lib/singleton";
import { InMemorySupportRepository, type SupportRepository } from "./support-repository";

export class SupportService {
  constructor(private readonly repo: SupportRepository) {}

  async submit(input: SupportMessage) {
    const message = { ...input, id: crypto.randomUUID(), status: "new" as const, createdAt: new Date().toISOString() };
    await this.repo.insert(message);
    return message;
  }
}

export const supportService = singleton("support-service", () => new SupportService(new InMemorySupportRepository()));
