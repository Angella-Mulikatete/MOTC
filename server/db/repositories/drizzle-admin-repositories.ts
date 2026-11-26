import { eq, sql } from "drizzle-orm";
import type { AdminUser, AdminUserRepository, NewAdminUser } from "@/server/admin/admin-user-repository";
import type { Side } from "@/core/trade/types";
import { TRADING_OPEN, type SettingsRepository, type SideStatus, type TradingStatus, type TreasurySnapshot } from "@/server/admin/settings-repository";
import type { Db } from "../client";
import { adminUsers, appSettings } from "../schema";

const toUser = (r: typeof adminUsers.$inferSelect): AdminUser => ({
  id: r.id,
  email: r.email,
  name: r.name,
  role: r.role,
  passwordHash: r.passwordHash,
  totpSecretEnc: r.totpSecretEnc,
  active: r.active,
  failedLogins: r.failedLogins,
  lockedUntil: r.lockedUntil?.toISOString(),
});

export class DrizzleAdminUserRepository implements AdminUserRepository {
  constructor(private readonly db: Db) {}

  async create(user: NewAdminUser) {
    const [row] = await this.db
      .insert(adminUsers)
      .values({ ...user, email: user.email.toLowerCase() })
      .returning();
    return toUser(row);
  }

  async findByEmail(email: string) {
    const [row] = await this.db.select().from(adminUsers).where(eq(adminUsers.email, email.toLowerCase())).limit(1);
    return row && toUser(row);
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(adminUsers).where(eq(adminUsers.id, id)).limit(1);
    return row && toUser(row);
  }

  async recordFailedLogin(id: string, lockUntil?: Date) {
    await this.db
      .update(adminUsers)
      .set(lockUntil ? { failedLogins: 0, lockedUntil: lockUntil } : { failedLogins: sql`${adminUsers.failedLogins} + 1` })
      .where(eq(adminUsers.id, id));
  }

  async recordSuccessfulLogin(id: string) {
    await this.db.update(adminUsers).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(adminUsers.id, id));
  }
}

const TRADING_KEY = "trading";
const TREASURY_KEY = "treasury";

export class DrizzleSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Db) {}

  async getTrading() {
    return { ...TRADING_OPEN, ...((await this.get(TRADING_KEY)) as Partial<TradingStatus> | undefined) };
  }

  /** Merges one side into the stored JSON in a single statement (`||` replaces that key only). */
  async setSide(side: Side, status: SideStatus, by: string) {
    const entry = sql`jsonb_build_object(${side}::text, ${JSON.stringify(status)}::jsonb)`;
    await this.db
      .insert(appSettings)
      .values({ key: TRADING_KEY, value: sql`${JSON.stringify(TRADING_OPEN)}::jsonb || ${entry}`, updatedBy: by })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: sql`${appSettings.value} || ${entry}`, updatedBy: by, updatedAt: new Date() } });
  }

  async getTreasury() {
    return (await this.get(TREASURY_KEY)) as TreasurySnapshot | undefined;
  }

  async setTreasury(snapshot: TreasurySnapshot) {
    await this.db
      .insert(appSettings)
      .values({ key: TREASURY_KEY, value: snapshot, updatedBy: "system:treasury" })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: snapshot, updatedAt: new Date() } });
  }

  private async get(key: string) {
    const [row] = await this.db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1);
    return row?.value;
  }
}
