import { expect, test, type Browser, type Page } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq, inArray } from "drizzle-orm";
import { user } from "../db/schema";
import { findSuburb } from "../lib/suburbs";

const db = drizzle(neon(process.env.TEST_DATABASE_URL!));
const run = Date.now();
const password = "correct-horse-battery";
const people = {
  buyer: { name: "Bryn Buyer", suburb: "Subiaco" },
  alfie: { name: "Alfie Seller", suburb: "Leederville" },
  bea: { name: "Bea Seller", suburb: "Fremantle" },
} as const;
type Who = keyof typeof people;
const email = (who: Who) => `test+${run}-x-${who}@traderight.test`;

// better-auth allows ~3 sign-ins / sign-ups per 10s per IP; space them out
let last = 0;
async function throttle(page: Page) {
  await page.waitForTimeout(Math.max(0, last + 3_500 - Date.now()));
  last = Date.now();
}

/** Signs up a verified member through the real API and returns a signed-in page in its own context. */
async function member(browser: Browser, baseURL: string, who: Who, i: number) {
  const page = await (await browser.newContext({ baseURL })).newPage();
  await throttle(page);
  const res = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      email: email(who), password, name: people[who].name, phone: "0400000000",
      licenceNumber: `EX${String(run).slice(-6)}${i}`, licenceState: "WA",
      homeSuburb: people[who].suburb, homeRegion: findSuburb(people[who].suburb)!.region, // register derives region the same way
    },
  });
  expect(res.ok(), await res.text()).toBe(true); // sign-up leaves the context signed in
  await db.update(user).set({ verificationStatus: "verified" }).where(eq(user.email, email(who)));
  return page;
}

test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  // requests, offers and messages cascade from user
  await db.delete(user).where(inArray(user.email, (Object.keys(people) as Who[]).map(email)));
});

test("post → two offers → accept → closed offer → chat", async ({ browser, baseURL }) => {
  test.setTimeout(300_000); // three members, ~20 page loads against the test branch
  const buyer = await member(browser, baseURL!, "buyer", 0);
  const alfie = await member(browser, baseURL!, "alfie", 1);
  const bea = await member(browser, baseURL!, "bea", 2);
  const need = `Need 20m of 2.5mm TPS ${run}`;

  // buyer posts a request
  await buyer.goto("/exchange/requests/new");
  await buyer.getByLabel("parts").check({ force: true });
  await buyer.getByLabel("What do you need?").fill(need);
  await buyer.getByRole("button", { name: "Post request" }).click();
  await expect(buyer).toHaveURL(/\/exchange\/requests\/[0-9a-f-]{36}/); // a uuid: [\w-]+ already matches /requests/new
  const requestUrl = new URL(buyer.url()).pathname;

  // both sellers find it on Discover and offer
  for (const [seller, price, details] of [[alfie, "40", `Alfie roll ${run}`], [bea, "35.50", `Bea roll ${run}`]] as const) {
    await seller.goto("/exchange?r=50");
    await expect(seller.getByText(need)).toBeVisible();
    await seller.goto(requestUrl);
    await seller.getByRole("button", { name: "Make an offer" }).first().click();
    await seller.getByLabel("Your price (AUD)").fill(price);
    await seller.getByLabel("What you're offering").fill(details);
    await seller.getByRole("button", { name: "Send offer" }).click();
    await expect(seller.getByText("Waiting for the buyer")).toBeVisible();
  }

  // buyer accepts Alfie's offer
  await buyer.reload();
  const alfieCard = buyer.getByRole("listitem").filter({ hasText: `Alfie roll ${run}` });
  await alfieCard.getByRole("button", { name: "Accept offer" }).click();
  await buyer.getByRole("button", { name: "Confirm" }).click();
  await expect(buyer.getByRole("link", { name: "Message Alfie" })).toBeVisible();

  // Bea's offer is closed; Alfie's is accepted
  await bea.reload();
  await expect(bea.getByText("Closed — the buyer chose another offer")).toBeVisible();
  await alfie.reload();
  await expect(alfie.getByText("Your offer: $40 · Accepted")).toBeVisible();

  // chat both ways (realtime when Pusher keys are set, otherwise the 5s refresh)
  await buyer.getByRole("link", { name: "Message Alfie" }).click();
  await expect(buyer).toHaveURL(/\/exchange\/threads\/[\w-]+/);
  const threadUrl = new URL(buyer.url()).pathname;
  await buyer.getByLabel("Message Alfie").fill(`Pickup at the depot? ${run}`);
  await buyer.getByLabel("Message Alfie").press("Enter");

  await alfie.getByRole("link", { name: "Message Bryn" }).click();
  await expect(alfie.getByText(`Pickup at the depot? ${run}`)).toBeVisible({ timeout: 15_000 });
  await alfie.getByLabel("Message Bryn").fill(`Yes, 7am works ${run}`);
  await alfie.getByLabel("Message Bryn").press("Enter");
  await expect(buyer.getByText(`Yes, 7am works ${run}`)).toBeVisible({ timeout: 15_000 });

  // the closed seller can't open the thread
  await bea.goto(threadUrl);
  await expect(bea.getByText(/could not be found/i)).toBeVisible();
});
