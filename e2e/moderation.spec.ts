import { expect, test, type Browser, type Page } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq, inArray } from "drizzle-orm";
import { invite, user } from "../db/schema";
import { TERMS_VERSION } from "../lib/terms";
import { findSuburb } from "../lib/suburbs";

const db = drizzle(neon(process.env.TEST_DATABASE_URL!));

/** Every sign-up needs a fresh invite code and the current terms version. */
async function inviteFields() {
  const inviteCode = `E2E${crypto.randomUUID().slice(0, 8).toUpperCase()}`; // any unique string works as a code
  await db.insert(invite).values({ code: inviteCode, createdBy: "test", note: "test", expiresAt: new Date(Date.now() + 86_400_000) });
  return { inviteCode, termsVersion: TERMS_VERSION };
}
const run = Date.now();
const password = "correct-horse-battery";
const people = {
  owner: { name: "Olive Owner", suburb: "Subiaco", role: "member" },
  reporter: { name: "Remy Reporter", suburb: "Leederville", role: "member" },
  viewer: { name: "Vic Viewer", suburb: "West Perth", role: "member" },
  admin: { name: "Ada Admin", suburb: "Perth", role: "admin" },
} as const;
type Who = keyof typeof people;
const email = (who: Who) => `test+${run}-m-${who}@traderight.test`;

// better-auth allows 3 sign-ups per IP until a 10s gap resets the count; this spec needs four
let last = 0;
let burst = 0;
async function throttle(page: Page) {
  const gap = ++burst > 3 ? ((burst = 1), 10_500) : 3_500;
  await page.waitForTimeout(Math.max(0, last + gap - Date.now()));
  last = Date.now();
}

/** Signs up a verified member (or admin, as gating.spec.ts makes one) and returns a signed-in page in its own context. */
async function member(browser: Browser, baseURL: string, who: Who, i: number) {
  const page = await (await browser.newContext({ baseURL })).newPage();
  await throttle(page);
  const res = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: { ...(await inviteFields()),
      email: email(who), password, name: people[who].name, phone: "0400000000",
      licenceNumber: `MD${String(run).slice(-6)}${i}`, licenceState: "WA",
      homeSuburb: people[who].suburb, homeRegion: findSuburb(people[who].suburb)!.state,
    },
  });
  expect(res.ok(), await res.text()).toBe(true); // sign-up leaves the context signed in
  await db.update(user).set({ verificationStatus: "verified", role: people[who].role }).where(eq(user.email, email(who)));
  return page;
}

test.afterAll(async () => {
  // requests and reports cascade from user; the audit log intentionally stays
  await db.delete(user).where(inArray(user.email, (Object.keys(people) as Who[]).map(email)));
});

test("member reports a request → admin hides it → gone from Discover for others", async ({ browser, baseURL }) => {
  test.setTimeout(240_000);
  const owner = await member(browser, baseURL!, "owner", 0);
  const reporter = await member(browser, baseURL!, "reporter", 1);
  const viewer = await member(browser, baseURL!, "viewer", 2);
  const admin = await member(browser, baseURL!, "admin", 3);
  const need = `Cheap breakers, DM me ${run}`;
  const reason = `Looks like spam ${run}`;

  await owner.goto("/exchange/requests/new");
  await owner.locator("label", { hasText: /^parts$/ }).click(); // the radio itself is sr-only inside its chip
  await owner.getByLabel("What do you need?").fill(need);
  await owner.getByRole("button", { name: "Post request" }).click();
  await expect(owner).toHaveURL(/\/exchange\/requests\/[0-9a-f-]{36}/);
  const requestUrl = new URL(owner.url()).pathname;

  await viewer.goto("/exchange?r=50");
  await expect(viewer.getByText(need)).toBeVisible();

  // a member reports it
  await reporter.goto(requestUrl);
  await reporter.getByRole("button", { name: "Report this request" }).click();
  await reporter.getByLabel("What's wrong?").fill(reason);
  await reporter.getByRole("button", { name: "Send report" }).click();
  await expect(reporter.getByText("Thanks — an admin will review it.")).toBeVisible();

  // the admin finds it in the queue and hides it
  await admin.goto("/admin/reports");
  await admin.getByRole("row").filter({ hasText: reason }).getByRole("link").click();
  await expect(admin.getByRole("heading", { name: "request report" })).toBeVisible();
  await admin.getByLabel(/^Note/).fill(`Spam, hidden by e2e ${run}`);
  await admin.getByRole("button", { name: "Hide" }).click();
  // the reload drops the resolve form (report no longer open); a toast and the target's visibility row show the result
  await expect(admin.getByText("Hidden. The report is resolved.")).toBeVisible();
  await expect(admin.getByText(/^Hidden \d/)).toBeVisible();
  await expect(admin.getByRole("button", { name: "Hide" })).toHaveCount(0);
  await admin.goto("/admin/reports");
  await expect(admin.getByText(reason)).toHaveCount(0);

  // other members can no longer see it; the owner sees why
  await viewer.goto("/exchange?r=50");
  await expect(viewer.getByRole("heading", { name: "Requests near you" })).toBeVisible(); // rendered before asserting absence
  await expect(viewer.getByText(need)).toHaveCount(0);
  await viewer.goto(requestUrl);
  await expect(viewer.getByRole("heading", { name: "Not found" })).toBeVisible();
  await owner.reload();
  await expect(owner.getByText("An admin hid this request after a report.")).toBeVisible();
});
