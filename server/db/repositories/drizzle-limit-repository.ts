import { and, desc, eq, ne } from "drizzle-orm";
import { TRADE_LIMIT_FIELDS, type LimitOverride, type SideLimits } from "@/core/limits";
import type { Side } from "@/core/trade/types";
import type { MsisdnCipher } from "@/server/lib/msisdn-cipher";
import type { Audit, LimitRepository } from "@/server/limits/limit-repository";
import type { Db } from "../client";
import { limits } from "../schema";

const GLOBAL = "global";

type Row = typeof limits.$inferSelect;

/** Only the fields the override sets; null columns inherit the global value. */
const overrideOf = (r: Row): LimitOverride =>
  Object.fromEntries(TRADE_LIMIT_FIELDS.filter((f) => r[f] !== null).map((f) => [f, r[f]]));

const auditOf = (r: Row): Audit => ({ reason: r.reason, updatedBy: r.updatedBy, updatedAt: r.updatedAt.toISOString() });

export class DrizzleLimitRepository implements LimitRepository {
  constructor(
    private readonly db: Db,
    private readonly cipher: MsisdnCipher,
  ) {}

  async getGlobal(side: Side) {
    const [r] = await this.db.select().from(limits).where(and(eq(limits.scope, GLOBAL), eq(limits.side, side))).limit(1);
    if (!r) return undefined;
    return {
      minUgx: r.minUgx!,
      maxUgx: r.maxUgx!,
      dailyMaxUgx: r.dailyMaxUgx!,
      monthlyMaxUgx: r.monthlyMaxUgx!,
      hourlyPayoutMaxUgx: r.hourlyPayoutMaxUgx!,
      ...auditOf(r),
    };
  }

  setGlobal(side: Side, values: SideLimits, audit: Omit<Audit, "updatedAt">) {
    return this.upsert(GLOBAL, side, { ...values, msisdnMasked: null }, audit);
  }

  async getOverride(msisdn: string, side: Side) {
    const [r] = await this.db.select().from(limits).where(and(eq(limits.scope, this.cipher.hash(msisdn)), eq(limits.side, side))).limit(1);
    return r && overrideOf(r);
  }

  setOverride(msisdn: string, msisdnMasked: string, side: Side, values: LimitOverride, audit: Omit<Audit, "updatedAt">) {
    const columns = Object.fromEntries(TRADE_LIMIT_FIELDS.map((f) => [f, values[f] ?? null]));
    return this.upsert(this.cipher.hash(msisdn), side, { ...columns, hourlyPayoutMaxUgx: null, msisdnMasked }, audit);
  }

  async removeOverride(id: string) {
    const rows = await this.db.delete(limits).where(and(eq(limits.id, id), ne(limits.scope, GLOBAL))).returning({ id: limits.id });
    return rows.length === 1;
  }

  async listOverrides() {
    const rows = await this.db.select().from(limits).where(ne(limits.scope, GLOBAL)).orderBy(desc(limits.updatedAt));
    return rows.map((r) => ({ id: r.id, side: r.side, msisdnMasked: r.msisdnMasked ?? "", limits: overrideOf(r), ...auditOf(r) }));
  }

  private async upsert(scope: string, side: Side, values: Partial<typeof limits.$inferInsert>, audit: Omit<Audit, "updatedAt">) {
    const set = { ...values, reason: audit.reason, updatedBy: audit.updatedBy, updatedAt: new Date() };
    await this.db
      .insert(limits)
      .values({ scope, side, ...set })
      .onConflictDoUpdate({ target: [limits.scope, limits.side], set });
  }
}
