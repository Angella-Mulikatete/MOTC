import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SecretBox } from "@/server/lib/secret-box";
import { InMemoryAdminUserRepository } from "./admin-user-repository";
import { AdminAuthService } from "./auth-service";
import { SessionTokens } from "./session-token";
import { totpAt } from "./totp";

const master = randomBytes(32).toString("base64");

async function setup() {
  let now = Date.UTC(2026, 10, 25, 9, 0, 0);
  const admins = new InMemoryAdminUserRepository();
  const auth = new AdminAuthService({ admins, totpBox: new SecretBox(master, "admin-totp"), now: () => now });
  const { user, password, totpSecret } = await auth.enroll("Ops@MOTC.ug", "Ops", "operator");
  const code = () => totpAt(totpSecret, now / 1000);
  return { auth, admins, user, password, code, advance: (ms: number) => (now += ms) };
}

describe("AdminAuthService", () => {
  it("signs in with password + current TOTP code, case-insensitive email", async () => {
    const { auth, password, code } = await setup();
    const result = await auth.login("ops@motc.ug", password, code());
    expect(result).toMatchObject({ ok: true, user: { email: "ops@motc.ug", role: "operator" } });
  });

  it("gives the same answer for a wrong password, wrong code or unknown email", async () => {
    const { auth, password, code } = await setup();
    expect(await auth.login("ops@motc.ug", "wrong", code())).toEqual({ ok: false, reason: "invalid" });
    expect(await auth.login("ops@motc.ug", password, "000000")).toEqual({ ok: false, reason: "invalid" });
    expect(await auth.login("nobody@motc.ug", password, code())).toEqual({ ok: false, reason: "invalid" });
  });

  it("locks the account after 5 failures, even for the right credentials, for 15 minutes", async () => {
    const { auth, password, code, advance } = await setup();
    for (let i = 0; i < 4; i++) expect((await auth.login("ops@motc.ug", "wrong", code())).ok).toBe(false);
    expect(await auth.login("ops@motc.ug", "wrong", code())).toEqual({ ok: false, reason: "locked" });
    expect(await auth.login("ops@motc.ug", password, code())).toEqual({ ok: false, reason: "locked" });
    advance(15 * 60_000 + 1);
    expect((await auth.login("ops@motc.ug", password, code())).ok).toBe(true);
  });

  it("refuses deactivated accounts and never stores the TOTP secret in plain text", async () => {
    const { auth, admins, user, password, code } = await setup();
    expect(user.totpSecretEnc).toMatch(/^v1:/);
    admins.users.get(user.id)!.active = false;
    expect(await auth.login("ops@motc.ug", password, code())).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("SessionTokens", () => {
  const tokens = new SessionTokens(new SecretBox(master, "admin-session"));

  it("round-trips a user id until expiry", () => {
    const { value, expires } = tokens.issue("user-1", 1_000);
    expect(tokens.read(value, 2_000)).toBe("user-1");
    expect(tokens.read(value, expires.getTime() + 1)).toBeUndefined();
  });

  it("rejects forged, tampered and foreign-key tokens", () => {
    const { value } = tokens.issue("user-1", 1_000);
    const [, exp, sig] = value.split(".");
    expect(tokens.read(`user-2.${exp}.${sig}`, 2_000)).toBeUndefined();
    expect(tokens.read(`user-1.${Number(exp) + 999_999}.${sig}`, 2_000)).toBeUndefined();
    expect(new SessionTokens(new SecretBox(randomBytes(32).toString("base64"), "admin-session")).read(value, 2_000)).toBeUndefined();
    expect(tokens.read(undefined)).toBeUndefined();
    expect(tokens.read("garbage")).toBeUndefined();
  });
});
