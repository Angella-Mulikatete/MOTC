import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getRepositories } from "@/server/db/repositories";
import { HttpError } from "@/server/lib/http";
import type { AdminRole, AdminUser } from "./admin-user-repository";
import { adminEnabled, sessionTokens } from "./index";
import { ADMIN_SESSION_COOKIE } from "./session-token";

/**
 * The signed-in admin for this request, re-checked against the database every time
 * (never cached), so a deactivated account loses access immediately. Request-time only:
 * call it inside a <Suspense> boundary.
 */
export async function currentAdmin(): Promise<AdminUser | undefined> {
  // Request-time only, before anything else. Without this the build (which has no secrets)
  // prerendered "not signed in" and cached a redirect to login, and a runtime prerender (which
  // has cookies) reached the session's expiry check and hit Date.now().
  await connection();
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!adminEnabled()) return undefined;
  const userId = sessionTokens().read(token);
  if (!userId) return undefined;
  const user = await getRepositories().admins.findById(userId);
  return user?.active ? user : undefined;
}

/** For pages: sends anyone not signed in to the login page. */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** For server actions: re-verifies the session (never trust the UI) and the role. */
export async function authorizeAction(role: AdminRole = "operator"): Promise<AdminUser> {
  const admin = await currentAdmin();
  if (!admin) throw new HttpError(401, "Your session has ended. Sign in again.");
  if (role === "operator" && admin.role !== "operator") throw new HttpError(403, "Only operators can do this");
  return admin;
}
