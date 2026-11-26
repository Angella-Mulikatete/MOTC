import { getRepositories } from "@/server/db/repositories";
import { env } from "@/server/env";
import { SecretBox } from "@/server/lib/secret-box";
import { singleton } from "@/server/lib/singleton";
import { limitService, orderService, paymentWorkflow } from "@/server/orders";
import { AdminActions } from "./admin-actions";
import { AdminAuthService } from "./auth-service";
import { SessionTokens } from "./session-token";

// Composition root for the ops console. Without ADMIN_SECRET the console is disabled.

export const adminEnabled = () => !!env().ADMIN_SECRET;

const box = (purpose: string) => {
  const secret = env().ADMIN_SECRET;
  if (!secret) throw new Error("ADMIN_SECRET is not set: the ops console is disabled");
  return new SecretBox(secret, purpose);
};

export const adminAuth = () =>
  singleton("admin-auth", () => new AdminAuthService({ admins: getRepositories().admins, totpBox: box("admin-totp") }));

export const sessionTokens = () => singleton("admin-sessions", () => new SessionTokens(box("admin-session")));

export const adminActions = () =>
  singleton(
    "admin-actions",
    () => {
      const { settings, findings, limits } = getRepositories();
      return new AdminActions({ orders: orderService, workflow: paymentWorkflow, settings, findings, limits, limitService });
    },
  );
