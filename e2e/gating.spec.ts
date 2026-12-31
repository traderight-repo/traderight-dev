import { expect, test, type Page } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq, inArray } from "drizzle-orm";
import { invite, user } from "../db/schema";
import { TERMS_VERSION } from "../lib/terms";

const db = drizzle(neon(process.env.TEST_DATABASE_URL!));

/** Every sign-up needs a fresh invite code and the current terms version. */
async function inviteFields() {
  const inviteCode = `E2E${crypto.randomUUID().slice(0, 8).toUpperCase()}`; // any unique string works as a code
  await db.insert(invite).values({ code: inviteCode, createdBy: "test", note: "test", expiresAt: new Date(Date.now() + 86_400_000) });
  return { inviteCode, termsVersion: TERMS_VERSION };
}
const run = Date.now();
const password = "correct-horse-battery";
const paths = ["/", "/licence", "/exchange", "/suspended", "/admin"];

const members = [
  { key: "pending", status: "pending", role: "member", landing: "/exchange", also: ["/licence"] }, // trades with an Unverified badge
  { key: "declined", status: "declined", role: "member", landing: "/licence" },
  { key: "verified", status: "verified", role: "member", landing: "/exchange" },
  { key: "suspended", status: "suspended", role: "member", landing: "/suspended" },
  { key: "admin", status: "pending", role: "admin", landing: "/admin" },
].map((m, i) => ({ also: [] as string[], ...m, email: `test+${run}-e2e-${m.key}@traderight.test`, licence: `EW${String(run).slice(-6)}${i}` }));

// better-auth allows ~3 sign-ins / sign-ups per 10s per IP; space them out
let last = 0;
async function throttle(page: Page) {
  await page.waitForTimeout(Math.max(0, last + 3_500 - Date.now()));
  last = Date.now();
}

test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await db.delete(user).where(inArray(user.email, members.map((m) => m.email)));
});

test("signed-out visitors see home; every gated page sends them to /sign-in", async ({ page }) => {
  for (const path of paths) {
    await page.goto(path);
    await expect(page, path).toHaveURL(path === "/" ? "/" : "/sign-in");
  }
});

for (const m of members) {
  test(`${m.key} always lands on ${m.landing}`, async ({ page, baseURL }) => {
    await throttle(page);
    const res = await page.request.post("/api/auth/sign-up/email", {
      headers: { origin: baseURL! },
      data: { ...(await inviteFields()),
        email: m.email, password, name: `E2E ${m.key}`, phone: "0400000000",
        licenceNumber: m.licence, licenceState: "WA", homeRegion: "WA",
      },
    });
    expect(res.ok(), await res.text()).toBe(true);
    await db.update(user).set({ verificationStatus: m.status, role: m.role }).where(eq(user.email, m.email));
    await page.context().clearCookies(); // sign-up signed us in; sign in again through the real form

    await throttle(page);
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(m.email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(m.landing);

    for (const path of paths) {
      await page.goto(path);
      await expect(page, path).toHaveURL(m.also.includes(path) ? path : m.landing);
    }

    if (m.key === "pending") {
      await page.goto("/exchange");
      await expect(page.getByRole("link", { name: "Upload your licence" }).first()).toBeVisible();
      await expect(page.getByRole("heading", { name: "Get started" })).toBeVisible();
      await expect(page.getByText("0 of 5 done")).toBeVisible();
      await page.getByRole("button", { name: "Hide this notice" }).click();
      await expect(page.getByRole("button", { name: "Hide this notice" })).toBeHidden();
    }
  });
}
