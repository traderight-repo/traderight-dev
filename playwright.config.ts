import { config } from "dotenv";
import { defineConfig, devices } from "@playwright/test";

config({ path: ".env.local" });

const testDb = process.env.TEST_DATABASE_URL;
if (!testDb || testDb === process.env.DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL must be set in .env.local to the Neon `test` branch (not the production DATABASE_URL).");
}
// shortcut: fixed port, not probed for availability; override with E2E_PORT if it clashes
const port = Number(process.env.E2E_PORT ?? 3107);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "e2e",
  workers: 1, // sign-in is rate limited per IP
  timeout: 120_000,
  use: { baseURL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npx next start -p ${port}`,
    url: baseURL,
    timeout: 300_000,
    reuseExistingServer: false,
    // process env wins over .env.local in Next, so the app talks to the test branch
    env: { DATABASE_URL: testDb, BETTER_AUTH_URL: baseURL },
  },
});
