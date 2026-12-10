import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRequest, offer, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { sendExchangeEmail } from "@/lib/email";
import { putRequestPhoto } from "@/lib/storage";
import {
  acceptOffer, canAccessThread, createRequest, getRequestForViewer, listFeed, listThreads, makeOffer, myRequests, parsePrice,
  sendMessage, setHomeSuburb, threadFor,
} from "@/lib/exchange";

// never hit Pusher (also mocked globally in vitest.setup.ts)
vi.mock("@/lib/realtime", () => ({ notifyThread: vi.fn(async () => {}) }));

const run = Date.now();
const ids: Record<string, string> = {};
const emails = vi.mocked(sendExchangeEmail);

async function member(key: string, homeSuburb: string | undefined, status = "verified") {
  const res = await auth.api.signUpEmail({
    body: {
      email: `test+${run}-ex-${key}@traderight.test`, password: "correct-horse-battery", name: `${key} Sparky`,
      phone: "0400000000", licenceNumber: `EX${String(run).slice(-5)}${Object.keys(ids).length}`, licenceState: "WA",
      homeRegion: "Perth Central", ...(homeSuburb && { homeSuburb }),
    },
  });
  ids[key] = res.user.id;
  await db.update(user).set({ verificationStatus: status }).where(eq(user.id, res.user.id));
}

const post = async (key: string, description = "Need a 32A RCBO, Clipsal") => {
  const r = await createRequest(ids[key], { category: "parts", description });
  if ("error" in r) throw new Error(r.error);
  return r.id;
};
const offerOf = async (requestId: string, key: string) =>
  (await db.select().from(offer).where(and(eq(offer.requestId, requestId), eq(offer.sellerId, ids[key]))))[0];
const viewer = async (key: string) =>
  (await db.select({ id: user.id, homeLat: user.homeLat, homeLng: user.homeLng }).from(user).where(eq(user.id, ids[key])))[0];

beforeAll(async () => {
  await member("buyer", "Subiaco");
  await member("s1", "Joondalup");
  await member("s2", "Mandurah");
  await member("stranger", "Perth");
  await member("pending", "Perth", "pending");
  await member("nosub", undefined);
}, 120_000);

afterAll(async () => {
  if (Object.keys(ids).length) await db.delete(user).where(inArray(user.id, Object.values(ids)));
});

test("sign-up stores the suburb centroid server-side; setHomeSuburb validates", async () => {
  const b = await viewer("buyer");
  expect([b.homeLat, b.homeLng]).toEqual([-31.947, 115.8286]);
  expect((await viewer("nosub")).homeLat).toBeNull();
  expect(await setHomeSuburb(ids.nosub, "Atlantis")).toMatch(/suburb/);
});

test("price parsing", () => {
  expect(["45", "45.50", "$1,000", "0", "abc", "45.555", "1000001"].map(parsePrice))
    .toEqual([4500, 4550, 100000, null, null, null, null]);
});

test("request photos must be JPEG (rejected before any upload)", async () => {
  expect(await putRequestPhoto("x", new TextEncoder().encode("\x89PNG\r\n\x1a\n").buffer as ArrayBuffer)).toBeNull();
});

test("posting: verified with a suburb only, valid fields", async () => {
  expect(await createRequest(ids.pending, { category: "parts", description: "Need a breaker" })).toEqual({ error: expect.stringMatching(/verified/) });
  expect(await createRequest(ids.nosub, { category: "parts", description: "Need a breaker" })).toEqual({ error: "Set your suburb first." });
  expect(await createRequest(ids.buyer, { category: "food", description: "Need a breaker" })).toEqual({ error: expect.stringMatching(/category/) });
  expect(await createRequest(ids.buyer, { category: "parts", description: "hi" })).toEqual({ error: expect.stringMatching(/5 to 1000/) });
  expect(await createRequest(ids.buyer, { category: "parts", description: "Need a breaker", photoUrl: "https://evil.example/x.jpg" }))
    .toEqual({ error: expect.any(String) });

  const id = await post("buyer");
  const [row] = await db.select().from(exchangeRequest).where(eq(exchangeRequest.id, id));
  expect(row).toMatchObject({ suburb: "Subiaco", lat: -31.947, region: "Perth Central", status: "open" });
});

test("offer, accept, thread and messaging", async () => {
  const reqId = await post("buyer");
  expect(await makeOffer(ids.buyer, reqId, { price: "45", details: "New in box", pickupSuburb: "Subiaco" })).toMatch(/own request/);
  expect(await makeOffer(ids.s1, reqId, { price: "45.555", details: "New in box", pickupSuburb: "Joondalup" })).toMatch(/price/);
  emails.mockClear();
  expect(await makeOffer(ids.s1, reqId, { price: "45", details: "New in box", pickupSuburb: "joondalup" })).toBeNull();
  expect(emails).toHaveBeenCalledWith("offer-received", expect.objectContaining({ id: ids.buyer }), expect.objectContaining({ PRICE: "$45" }), expect.any(String));
  expect(await makeOffer(ids.s1, reqId, { price: "40", details: "Again", pickupSuburb: "Joondalup" })).toMatch(/already made an offer/);
  expect(await makeOffer(ids.s2, reqId, { price: "50.5", details: "Used, works", pickupSuburb: "Mandurah" })).toBeNull();

  const a = await offerOf(reqId, "s1");
  const b = await offerOf(reqId, "s2");
  expect(a.pickupSuburb).toBe("Joondalup");

  // non-buyers see only their own offer; no contact details anywhere
  const asS2 = await getRequestForViewer(ids.s2, reqId);
  expect(asS2?.offers.map((o) => o.id)).toEqual([b.id]);
  expect((await getRequestForViewer(ids.buyer, reqId))?.offers).toHaveLength(2);
  expect(JSON.stringify(asS2)).not.toMatch(/@traderight\.test|0400000000/);

  expect(await acceptOffer(ids.s1, a.id)).toBeTruthy(); // not the buyer
  emails.mockClear();
  expect(await acceptOffer(ids.buyer, a.id)).toBeNull();
  expect((await offerOf(reqId, "s1")).status).toBe("accepted");
  expect((await offerOf(reqId, "s2")).status).toBe("closed");
  expect((await db.select().from(exchangeRequest).where(eq(exchangeRequest.id, reqId)))[0].status).toBe("accepted");
  expect(emails.mock.calls.map((c) => c[0]).sort()).toEqual(["offer-accepted", "offer-closed"]);

  expect(await makeOffer(ids.stranger, reqId, { price: "30", details: "Spare one", pickupSuburb: "Perth" })).toMatch(/no longer/);

  const access = await Promise.all(["buyer", "s1", "s2", "stranger"].map((k) => canAccessThread(ids[k], a.id)));
  expect(access).toEqual([true, true, false, false]);
  expect(await sendMessage(ids.s2, a.id, "hello?")).toBeTruthy();
  expect(await sendMessage(ids.buyer, a.id, "  ")).toBeTruthy();
  expect(await sendMessage(ids.buyer, a.id, "Can I grab it at 5?")).toBeNull();
  expect(await sendMessage(ids.s1, a.id, "Sure")).toBeNull();

  const t = await threadFor(ids.buyer, a.id);
  expect(t?.other).toEqual({ id: ids.s1, firstName: "s1", suburb: "Joondalup" });
  expect(t?.messages.map((m) => m.body)).toEqual(["Can I grab it at 5?", "Sure"]);
  expect(await threadFor(ids.stranger, a.id)).toBeNull();
  const inbox = await listThreads(ids.s1);
  expect(inbox.find((x) => x.offerId === a.id)).toMatchObject({ otherFirstName: "buyer", lastMessage: "Sure", isBuyer: false });

  // suspended mid-flow
  await db.update(user).set({ verificationStatus: "suspended" }).where(eq(user.id, ids.buyer));
  expect(await canAccessThread(ids.buyer, a.id)).toBe(false);
  expect(await sendMessage(ids.buyer, a.id, "still there?")).toBeTruthy();
  await db.update(user).set({ verificationStatus: "verified" }).where(eq(user.id, ids.buyer));
}, 90_000); // ~40 sequential round trips to Neon

test("concurrent accepts: exactly one wins", async () => {
  const reqId = await post("buyer", "Need a 20m reel of 2.5mm TPS");
  await makeOffer(ids.s1, reqId, { price: "60", details: "Full reel", pickupSuburb: "Joondalup" });
  await makeOffer(ids.s2, reqId, { price: "55", details: "Full reel", pickupSuburb: "Mandurah" });
  const [a, b] = [await offerOf(reqId, "s1"), await offerOf(reqId, "s2")];
  const results = await Promise.all([acceptOffer(ids.buyer, a.id), acceptOffer(ids.buyer, b.id)]);
  expect(results.filter((r) => r === null)).toHaveLength(1);
  const statuses = (await db.select().from(offer).where(eq(offer.requestId, reqId))).map((o) => o.status).sort();
  expect(statuses).toEqual(["accepted", "closed"]);
  // Profile counts offers per request (single-table select)
  expect((await myRequests(ids.buyer)).find((r) => r.id === reqId)?.offerCount).toBe(2);
});

test("feed filters by radius, nearest first, excluding own requests", async () => {
  const near = await post("buyer", "Subiaco request"); // ~1 km from Perth
  const mid = await post("s1", "Joondalup request"); // ~25 km
  const far = await post("s2", "Mandurah request"); // ~65 km
  const ours = [near, mid, far];
  const feed = async (key: string, radiusKm?: unknown) =>
    (await listFeed(await viewer(key), { radiusKm })).filter((r) => ours.includes(r.id));

  expect((await feed("stranger")).map((r) => r.id)).toEqual([near]);
  const wide = await feed("stranger", "50");
  expect(wide.map((r) => r.id)).toEqual([near, mid]);
  expect(wide[0].distanceKm).toBeLessThan(wide[1].distanceKm);
  expect(wide[1]).toMatchObject({ suburb: "Joondalup", buyerFirstName: "s1", offerCount: 0 });
  expect(Object.keys(wide[0])).not.toContain("email");
  expect((await feed("stranger", 999)).map((r) => r.id)).toEqual([near, mid]); // clamped to 50 km
  expect((await feed("buyer", 50)).map((r) => r.id)).toEqual([mid]); // own excluded
  expect(await listFeed({ id: ids.nosub, homeLat: null, homeLng: null })).toEqual([]);
});
