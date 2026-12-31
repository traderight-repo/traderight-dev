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
    data: { ...(await inviteFields()),
      email: email(who), password, name: people[who].name, phone: "0400000000",
      licenceNumber: `EX${String(run).slice(-6)}${i}`, licenceState: "WA",
      homeSuburb: people[who].suburb, homeRegion: findSuburb(people[who].suburb)!.state, // register derives region the same way
    },
  });
  expect(res.ok(), await res.text()).toBe(true); // sign-up leaves the context signed in
  await db.update(user).set({ verificationStatus: "verified" }).where(eq(user.email, email(who)));
  return page;
}

/** Buyer posts a request; returns its path. */
async function post(buyer: Page, need: string) {
  await buyer.goto("/exchange/requests/new");
  await buyer.locator("label", { hasText: /^parts$/ }).click(); // the radio itself is sr-only inside its chip
  await buyer.getByLabel("What do you need?").fill(need);
  await buyer.getByRole("button", { name: "Post request" }).click();
  await expect(buyer).toHaveURL(/\/exchange\/requests\/[0-9a-f-]{36}/); // a uuid: [\w-]+ already matches /requests/new
  return new URL(buyer.url()).pathname;
}

/** Seller finds the request on Discover and offers. */
async function makeOffer(seller: Page, need: string, requestUrl: string, price: string, details: string) {
  await seller.goto("/exchange?r=50");
  await expect(seller.getByText(need)).toBeVisible();
  await seller.goto(requestUrl);
  await seller.getByLabel("Your price (AUD)").fill(price);
  await seller.getByLabel("What you're offering").fill(details);
  await seller.getByRole("button", { name: "Send offer" }).click();
  await expect(seller.getByText("Waiting for the buyer")).toBeVisible();
}

/** Buyer (on the request page) accepts the offer whose details match. */
async function accept(buyer: Page, details: string, sellerName: string) {
  await buyer.reload();
  await buyer.getByRole("listitem").filter({ hasText: details }).getByRole("button", { name: "Accept offer" }).click();
  await buyer.getByRole("button", { name: "Confirm" }).click();
  // every offer has a Message link now, so check the offer itself turned accepted
  await expect(buyer.getByRole("listitem").filter({ hasText: details })).toContainText("Accepted");
}

test.describe.configure({ mode: "serial" });

let buyer: Page, alfie: Page, bea: Page;

test.afterAll(async () => {
  // requests, offers, messages and reviews cascade from user
  await db.delete(user).where(inArray(user.email, (Object.keys(people) as Who[]).map(email)));
});

test("post → two offers → accept → closed offer → chat → both confirm → blind reviews", async ({ browser, baseURL }) => {
  test.setTimeout(300_000); // three members, ~30 page loads against the test branch
  buyer = await member(browser, baseURL!, "buyer", 0);
  alfie = await member(browser, baseURL!, "alfie", 1);
  bea = await member(browser, baseURL!, "bea", 2);
  const need = `Need 20m of 2.5mm TPS ${run}`;

  const requestUrl = await post(buyer, need);
  await makeOffer(alfie, need, requestUrl, "40", `Alfie roll ${run}`);
  await makeOffer(bea, need, requestUrl, "35.50", `Bea roll ${run}`);
  await accept(buyer, `Alfie roll ${run}`, "Alfie");

  // Bea's offer is closed; Alfie's is accepted
  await bea.reload();
  await expect(bea.getByText("Closed — the buyer chose another offer")).toBeVisible();
  await alfie.reload();
  await expect(alfie.getByText("Your offer · Accepted")).toBeVisible();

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
  await expect(bea.getByRole("heading", { name: "Not found" })).toBeVisible();

  // both confirm the handover; it completes only after the second
  await buyer.getByRole("button", { name: "Confirm completed" }).click();
  await expect(buyer.getByText("You confirmed. Waiting for Alfie to confirm.")).toBeVisible();
  await alfie.reload();
  await expect(alfie.getByText("Bryn confirmed. Waiting for you.")).toBeVisible();
  await alfie.getByRole("button", { name: "Confirm completed" }).click();
  await expect(alfie.getByText(/✓ Completed/)).toBeVisible();
  await buyer.reload();
  await expect(buyer.getByText(/✓ Completed/)).toBeVisible();

  // blind reviews (inside the collapsed status banner): the buyer's stays hidden from Alfie until Alfie reviews too
  await buyer.getByText("Leave a review", { exact: true }).click();
  await buyer.getByRole("radio", { name: "5 stars" }).check({ force: true }); // sr-only input inside a star label
  await buyer.getByRole("button", { name: "Submit review" }).click();
  await expect(buyer.getByText("Hidden until Alfie reviews")).toBeVisible();
  await alfie.reload();
  await alfie.getByText("Leave a review", { exact: true }).click();
  await expect(alfie.getByRole("button", { name: "Submit review" })).toBeVisible();
  await expect(alfie.getByText("Bryn's review of you")).toHaveCount(0);
  await alfie.getByRole("radio", { name: "4 stars" }).check({ force: true });
  await alfie.getByRole("button", { name: "Submit review" }).click();
  await expect(alfie.getByText("Bryn's review of you")).toBeVisible();
  await buyer.reload();
  await buyer.locator("summary").getByText("Reviews", { exact: true }).click();
  await expect(buyer.getByText("Alfie's review of you")).toBeVisible();

  // Alfie's public profile counts the buyer's review as a seller rating only
  await buyer.getByRole("link", { name: "Alfie", exact: true }).click();
  const stats = buyer.getByRole("region", { name: "Member stats" });
  const asSeller = stats.locator("div").filter({ hasText: "As seller" });
  await expect(asSeller.locator("dd")).toHaveText("★ 5.0");
  await expect(asSeller.locator("dt")).toContainText("1 review");
  await expect(stats.locator("div").filter({ hasText: "As buyer" }).locator("dd")).toHaveText("—");
});

test("didn't go ahead → buyer reopens → earlier offer pending again → accept it", async () => {
  test.setTimeout(240_000);
  const need = `Need a 32A RCBO ${run}`;
  const requestUrl = await post(buyer, need);
  await makeOffer(alfie, need, requestUrl, "60", `Alfie RCBO ${run}`);
  await makeOffer(bea, need, requestUrl, "55", `Bea RCBO ${run}`);
  await accept(buyer, `Alfie RCBO ${run}`, "Alfie");
  await bea.reload();
  await expect(bea.getByText("Closed — the buyer chose another offer")).toBeVisible();

  // Alfie says it didn't go ahead
  await alfie.reload();
  await alfie.getByRole("link", { name: "Message Bryn" }).click();
  await alfie.getByRole("button", { name: "Didn't go ahead" }).click();
  await alfie.getByLabel(/Reason/).fill(`Sold out ${run}`);
  await alfie.getByRole("button", { name: "Confirm it didn't go ahead" }).click();
  await expect(alfie.getByText("This exchange didn't go ahead. The chat is read-only.")).toBeVisible();

  // the buyer reopens; Bea's closed offer is pending again, Alfie's stays cancelled
  await buyer.reload();
  await buyer.getByRole("button", { name: "Reopen request" }).click();
  await expect(buyer.getByText("Request reopened")).toBeVisible();
  await expect(buyer.getByRole("listitem").filter({ hasText: `Alfie RCBO ${run}` })).toContainText("Didn't go ahead");
  await bea.reload();
  await expect(bea.getByText("Waiting for the buyer")).toBeVisible();

  await accept(buyer, `Bea RCBO ${run}`, "Bea");
  await bea.reload();
  await expect(bea.getByText("Your offer · Accepted")).toBeVisible();
});

test("chat on a pending offer → buyer accepts from the thread → the other thread turns read-only", async () => {
  test.setTimeout(240_000);
  const need = `Need 20A MCB clips ${run}`;
  const requestUrl = await post(buyer, need);
  await makeOffer(alfie, need, requestUrl, "40", `Alfie clips ${run}`);
  await makeOffer(bea, need, requestUrl, "45", `Bea clips ${run}`);

  // the seller negotiates before anything is accepted
  await alfie.getByRole("link", { name: "Message Bryn" }).click();
  await expect(alfie.getByText("waiting for Bryn to accept")).toBeVisible();
  await alfie.getByLabel("Message Bryn").fill(`Can do $35 cash ${run}`);
  await alfie.getByLabel("Message Bryn").press("Enter");
  await expect(alfie.getByText(`Can do $35 cash ${run}`)).toBeVisible();

  await buyer.reload();
  await buyer.getByRole("listitem").filter({ hasText: `Alfie clips ${run}` }).getByRole("link", { name: "Message Alfie" }).click();
  await expect(buyer.getByText(`Can do $35 cash ${run}`)).toBeVisible({ timeout: 15_000 });
  await buyer.getByLabel("Message Alfie").fill(`Deal ${run}`);
  await buyer.getByLabel("Message Alfie").press("Enter");
  await expect(alfie.getByText(`Deal ${run}`)).toBeVisible({ timeout: 15_000 });

  // accept from the chat: it stays open, now as the accepted exchange
  await buyer.getByRole("button", { name: "Accept offer" }).click();
  await buyer.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(buyer.getByRole("button", { name: "Confirm completed" })).toBeVisible();
  await expect(buyer).toHaveURL(/\/exchange\/threads\//);

  // Bea's offer closed; her chat is read-only
  await bea.reload();
  await expect(bea.getByText("Closed — the buyer chose another offer")).toBeVisible();
  await bea.getByRole("link", { name: "Open chat" }).click();
  await expect(bea.getByText("This request went to another offer.")).toBeVisible();
  await expect(bea.getByLabel("Message Bryn")).toHaveCount(0);
});
