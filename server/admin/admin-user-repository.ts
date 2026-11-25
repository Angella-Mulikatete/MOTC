export type AdminRole = "viewer" | "operator";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  passwordHash: string;
  totpSecretEnc: string;
  active: boolean;
  failedLogins: number;
  lockedUntil?: string;
}

export type NewAdminUser = Pick<AdminUser, "email" | "name" | "role" | "passwordHash" | "totpSecretEnc">;

/** Persistence port for ops console accounts (doc table: admin_users). */
export interface AdminUserRepository {
  create(user: NewAdminUser): Promise<AdminUser>;
  findByEmail(email: string): Promise<AdminUser | undefined>;
  findById(id: string): Promise<AdminUser | undefined>;
  recordFailedLogin(id: string, lockUntil?: Date): Promise<void>;
  recordSuccessfulLogin(id: string): Promise<void>;
}

export class InMemoryAdminUserRepository implements AdminUserRepository {
  readonly users = new Map<string, AdminUser>();

  async create(user: NewAdminUser) {
    const created: AdminUser = { ...user, email: user.email.toLowerCase(), id: crypto.randomUUID(), active: true, failedLogins: 0 };
    this.users.set(created.id, created);
    return created;
  }

  async findByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email.toLowerCase());
  }

  async findById(id: string) {
    return this.users.get(id);
  }

  async recordFailedLogin(id: string, lockUntil?: Date) {
    const u = this.users.get(id);
    if (u) Object.assign(u, { failedLogins: lockUntil ? 0 : u.failedLogins + 1, lockedUntil: lockUntil?.toISOString() });
  }

  async recordSuccessfulLogin(id: string) {
    const u = this.users.get(id);
    if (u) Object.assign(u, { failedLogins: 0, lockedUntil: undefined });
  }
}
