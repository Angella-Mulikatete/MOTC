import { eq, sql } from "drizzle-orm";
import type { AdminUser, AdminUserRepository, NewAdminUser } from "@/server/admin/admin-user-repository";
import { TRADING_OPEN, type SettingsRepository, type TradingStatus } from "@/server/admin/settings-repository";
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

export class DrizzleSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Db) {}

  async getTrading() {
    const [row] = await this.db.select().from(appSettings).where(eq(appSettings.key, TRADING_KEY)).limit(1);
    return (row?.value as TradingStatus | undefined) ?? TRADING_OPEN;
  }

  async setTrading(status: TradingStatus, by: string) {
    await this.db
      .insert(appSettings)
      .values({ key: TRADING_KEY, value: status, updatedBy: by })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: status, updatedBy: by, updatedAt: new Date() } });
  }
}
