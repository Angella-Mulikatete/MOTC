import type { SecretBox } from "@/server/lib/secret-box";

export const ADMIN_SESSION_COOKIE = "motc_admin";
export const SESSION_TTL_MS = 8 * 60 * 60_000;

/**
 * Stateless signed session: `userId.expiresAt.signature`. The user is still looked up
 * (and must be active) on every request, so deactivating an account takes effect at once.
 */
export class SessionTokens {
  constructor(private readonly box: SecretBox) {}

  issue(userId: string, now = Date.now()): { value: string; expires: Date } {
    const expires = new Date(now + SESSION_TTL_MS);
    const payload = `${userId}.${expires.getTime()}`;
    return { value: `${payload}.${this.box.sign(payload)}`, expires };
  }

  /** The user id, or undefined if the token is malformed, forged or expired. */
  read(token: string | undefined, now = Date.now()): string | undefined {
    const [userId, expiresAt, signature] = token?.split(".") ?? [];
    if (!userId || !expiresAt || !signature) return undefined;
    if (!this.box.verify(`${userId}.${expiresAt}`, signature)) return undefined;
    return Number(expiresAt) > now ? userId : undefined;
  }
}
