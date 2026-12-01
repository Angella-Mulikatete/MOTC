import type { LimitOverride, SideLimits } from "@/core/limits";
import type { Side } from "@/core/trade/types";

export interface Audit {
  reason: string;
  updatedBy: string;
  updatedAt: string;
}

export interface StoredOverride extends Audit {
  id: string;
  side: Side;
  msisdnMasked: string;
  limits: LimitOverride;
}

/** Persistence for trading limits (doc table: limits). Phone numbers are matched by hash, never listed in full. */
export interface LimitRepository {
  getGlobal(side: Side): Promise<(SideLimits & Audit) | undefined>;
  setGlobal(side: Side, limits: SideLimits, audit: Omit<Audit, "updatedAt">): Promise<void>;
  getOverride(msisdn: string, side: Side): Promise<LimitOverride | undefined>;
  /** Upserts the override for this number and side. */
  setOverride(msisdn: string, msisdnMasked: string, side: Side, limits: LimitOverride, audit: Omit<Audit, "updatedAt">): Promise<void>;
  removeOverride(id: string): Promise<boolean>;
  listOverrides(): Promise<StoredOverride[]>;
}

export class InMemoryLimitRepository implements LimitRepository {
  private readonly globals = new Map<Side, SideLimits & Audit>();
  /** Keyed by "msisdn:side"; the stored value never holds the full number. */
  private readonly overrides = new Map<string, StoredOverride>();

  async getGlobal(side: Side) {
    return this.globals.get(side);
  }

  async setGlobal(side: Side, limits: SideLimits, audit: Omit<Audit, "updatedAt">) {
    this.globals.set(side, { ...limits, ...audit, updatedAt: new Date().toISOString() });
  }

  async getOverride(msisdn: string, side: Side) {
    return this.overrides.get(`${msisdn}:${side}`)?.limits;
  }

  async setOverride(msisdn: string, msisdnMasked: string, side: Side, limits: LimitOverride, audit: Omit<Audit, "updatedAt">) {
    const key = `${msisdn}:${side}`;
    const id = this.overrides.get(key)?.id ?? crypto.randomUUID();
    this.overrides.set(key, { id, msisdnMasked, side, limits, ...audit, updatedAt: new Date().toISOString() });
  }

  async removeOverride(id: string) {
    const entry = [...this.overrides].find(([, o]) => o.id === id);
    return entry ? this.overrides.delete(entry[0]) : false;
  }

  async listOverrides() {
    return [...this.overrides.values()].map((o) => ({ ...o })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}
