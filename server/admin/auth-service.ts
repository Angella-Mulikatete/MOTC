import { randomBytes } from "node:crypto";
import type { SecretBox } from "@/server/lib/secret-box";
import type { AdminRole, AdminUser, AdminUserRepository } from "./admin-user-repository";
import { hashPassword, verifyPassword } from "./password";
import { generateTotpSecret, verifyTotp } from "./totp";

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60_000;

export type LoginResult = { ok: true; user: AdminUser } | { ok: false; reason: "invalid" | "locked" };

/**
 * Email + password + TOTP sign-in. Failures never say which factor was wrong, unknown
 * emails cost the same time as known ones, and repeated failures lock the account.
 */
export class AdminAuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly deps: { admins: AdminUserRepository; totpBox: SecretBox; now?: () => number },
  ) {}

  private now() {
    return this.deps.now?.() ?? Date.now();
  }

  async login(email: string, password: string, code: string): Promise<LoginResult> {
    const user = await this.deps.admins.findByEmail(email.trim());
    if (!user || !user.active) {
      await verifyPassword(password, await (this.dummyHash ??= hashPassword("timing-equaliser")));
      return { ok: false, reason: "invalid" };
    }
    if (user.lockedUntil && Date.parse(user.lockedUntil) > this.now()) return { ok: false, reason: "locked" };

    const passwordOk = await verifyPassword(password, user.passwordHash);
    const codeOk = verifyTotp(this.deps.totpBox.decrypt(user.totpSecretEnc), code, this.now() / 1000);
    if (passwordOk && codeOk) {
      await this.deps.admins.recordSuccessfulLogin(user.id);
      return { ok: true, user };
    }

    const lock = user.failedLogins + 1 >= MAX_FAILED_LOGINS ? new Date(this.now() + LOCK_MS) : undefined;
    await this.deps.admins.recordFailedLogin(user.id, lock);
    return { ok: false, reason: lock ? "locked" : "invalid" };
  }

  /** Creates an account with a random password and TOTP secret, returned once for hand-over. */
  async enroll(email: string, name: string, role: AdminRole) {
    const password = randomBytes(18).toString("base64url");
    const totpSecret = generateTotpSecret();
    const user = await this.deps.admins.create({
      email,
      name,
      role,
      passwordHash: await hashPassword(password),
      totpSecretEnc: this.deps.totpBox.encrypt(totpSecret),
    });
    return { user, password, totpSecret };
  }
}
