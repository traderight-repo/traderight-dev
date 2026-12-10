import { config } from "dotenv";
import { defineConfig, devices } from "@playwright/test";

config({ path: ".env.local" });

const testDb = process.env.TEST_DATABASE_URL;
if (!testDb || testDb === process.env.DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL must be set in .env.local to the Neon `test` branch (not the production DATABASE_URL).");
}
// shortcut: fixed port, not probed for availability; override with E2E_PORT if it clashes
const port = Number(process.env.E2E_PORT ?? 3107);
// E2E_BASE_URL runs against a deployed preview (which must use the test DB) instead of a local server
const remote = process.env.E2E_BASE_URL;
const baseURL = remote ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "e2e",
  workers: 1, // sign-in is rate limited per IP
  timeout: 120_000,
  // every gated page reads the session from the Neon test branch, and redirects after streaming starts run client-side
  expect: { timeout: 15_000 },
  use: { baseURL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: remote ? undefined : {
    command: `npm run build && npx next start -p ${port}`,
    url: baseURL,
    timeout: 300_000,
    reuseExistingServer: false,
    // process env wins over .env.local in Next, so the app talks to the test branch
    // a dummy Resend key: sign-ups to fake @traderight.test addresses must never send real email
    env: { DATABASE_URL: testDb, BETTER_AUTH_URL: baseURL, RESEND_API_KEY: "re_e2e_disabled" },
  },
});
