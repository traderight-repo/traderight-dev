import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

config({ path: ".env.local" });

// tests write users and submissions: never let them fall back to the production DATABASE_URL
const testDb = process.env.TEST_DATABASE_URL;
if (!testDb || testDb === process.env.DATABASE_URL) {
  throw new Error(
    "TEST_DATABASE_URL must be set in .env.local to the Neon `test` branch (not the production DATABASE_URL).",
  );
}

export default defineConfig({
  test: {
    // real Neon DB: cold start + password hashing exceed the 5s default
    testTimeout: 20_000,
    setupFiles: ["./vitest.setup.ts"],
    env: { DATABASE_URL: testDb },
    exclude: [...configDefaults.exclude, "e2e/**", ".claude/**"],
  },
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
