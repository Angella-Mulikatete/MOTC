import { z } from "zod";

const base64Key = z
  .string()
  .refine((v) => Buffer.from(v, "base64").length === 32, { error: "Must be 32 bytes, base64-encoded" });

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.url().optional(),
    TEST_DATABASE_URL: z.url().optional(),
    MSISDN_ENCRYPTION_KEY: base64Key.optional(),
    /** Ops console: signs admin sessions and encrypts TOTP secrets. Admin sign-in is disabled without it. */
    ADMIN_SECRET: base64Key.optional(),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
    TEST_REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
    MOTC_SIMULATE_PAYMENTS: z.enum(["true", "false"]).optional(),
  })
  .refine((env) => !env.DATABASE_URL || env.MSISDN_ENCRYPTION_KEY, {
    error: "MSISDN_ENCRYPTION_KEY is required when DATABASE_URL is set",
    path: ["MSISDN_ENCRYPTION_KEY"],
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validated server environment. Parsed on first use, so `next build` doesn't need runtime secrets. */
export function env(): Env {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment:\n${issues}`);
  }
  cached = result.data;
  return cached;
}
