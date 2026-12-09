import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

config({ path: ".env.local" });

export default defineConfig({
  // real Neon DB: cold start + password hashing exceed the 5s default
  test: { testTimeout: 20_000, setupFiles: ["./vitest.setup.ts"] },
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
