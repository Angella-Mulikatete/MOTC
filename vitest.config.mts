import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";
import { defineConfig } from "vitest/config";

// Same .env / .env.local loading as Next (TEST_DATABASE_URL enables integration tests).
nextEnv.loadEnvConfig(process.cwd());

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**"],
    globalSetup: ["./tests/global-setup.ts"],
    // Integration tests hit real Postgres/Redis/LND; 5s is too tight when the machine is busy.
    testTimeout: 20_000,
  },
});
