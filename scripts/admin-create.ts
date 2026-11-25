/**
 * Creates an ops console account and prints its one-time credentials.
 *
 *   bun run admin:create <email> "<name>" <viewer|operator>
 *
 * Hand the password over securely and have the person add the TOTP link to an
 * authenticator app (paste it, or turn it into a QR code). Neither is shown again.
 */
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const [email, name, role] = process.argv.slice(2);
if (!email || !name || (role !== "viewer" && role !== "operator")) {
  console.error('Usage: bun run admin:create <email> "<name>" <viewer|operator>');
  process.exit(1);
}

const { env } = await import("@/server/env");
if (!env().DATABASE_URL || !env().ADMIN_SECRET) {
  console.error("DATABASE_URL and ADMIN_SECRET must be set (see .env.example).");
  process.exit(1);
}

const { adminAuth } = await import("@/server/admin");
const { totpUri } = await import("@/server/admin/totp");

const { user, password, totpSecret } = await adminAuth().enroll(email, name, role);
console.log(
  [
    `Created ${user.role} ${user.email}`,
    `Password (shown once): ${password}`,
    `TOTP secret:          ${totpSecret}`,
    `Authenticator link:   ${totpUri(totpSecret, user.email)}`,
  ].join("\n"),
);
process.exit(0);
