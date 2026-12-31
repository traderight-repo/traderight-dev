import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRequest, notification, offer, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { sendExchangeEmail } from "@/lib/email";
import { putRequestPhoto } from "@/lib/storage";
import { testInvite } from "@/lib/test-invite";
import {
  acceptOffer, canAccessThread, cancelExchange, closeRequest, confirmCompletion, createRequest, FEED_PAGE_SIZE, getRequestForViewer, listFeed,
  listThreads, makeOffer, markThreadRead, myRequests, parsePrice, parseQuantity, reopenRequest, sendMessage, setHomeSuburb, threadFor, unreadThreadCount,
} from "@/lib/exchange";
import {
  listNotifications, markAllNotificationsRead, markNotificationRead, notifyNewMessage, unreadNotificationCount,
} from "@/lib/notifications";

// never hit Pusher (also mocked globally in vitest.setup.ts)
vi.mock("@/lib/realtime", () => ({ notifyThread: vi.fn(async () => {}), notifyUser: vi.fn(async () => {}) }));
// sendMessage's after-response work is driven explicitly below (notifyNewMessage), so it can't race the assertions
vi.mock("@/lib/notifications", async (importActual) => ({ ...(await importActual<typeof import("@/lib/notifications")>()), inBackground: vi.fn() }));

const run = Date.now();
const ids: Record<string, string> = {};
const emails = vi.mocked(sendExchangeEmail);

async function member(key: string, homeSuburb: string | undefined, status = "verified") {
  const res = await auth.api.signUpEmail({
    body: { ...(await testInvite()),
      email: `test+${run}-ex-${key}@traderight.test`, password: "correct-horse-battery", name: `${key} Sparky`,
      phone: "0400000000", licenceNumber: `EX${String(run).slice(-5)}${Object.keys(ids).length}`, licenceState: "WA",
      homeRegion: "WA", ...(homeSuburb && { homeSuburb }),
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

test("posting: active members (verified or pending) with a suburb only, valid fields", async () => {
  const pendingPost = await createRequest(ids.pending, { category: "parts", description: "Need a breaker" });
  expect(pendingPost).toEqual({ id: expect.any(String) });
  if ("id" in pendingPost) await db.delete(exchangeRequest).where(eq(exchangeRequest.id, pendingPost.id)); // keep later feed counts clean
  expect(await createRequest(ids.nosub, { category: "parts", description: "Need a breaker" })).toEqual({ error: "Set your suburb first." });
  expect(await createRequest(ids.buyer, { category: "food", description: "Need a breaker" })).toEqual({ error: expect.stringMatching(/category/) });
  expect(await createRequest(ids.buyer, { category: "parts", description: "hi" })).toEqual({ error: expect.stringMatching(/5 to 1000/) });
  expect(await createRequest(ids.buyer, { category: "parts", description: "Need a breaker", photoUrl: "https://evil.example/x.jpg" }))
    .toEqual({ error: expect.any(String) });

  const id = await post("buyer");
  const [row] = await db.select().from(exchangeRequest).where(eq(exchangeRequest.id, id));
  expect(row).toMatchObject({ suburb: "Subiaco WA 6008", lat: -31.947, region: "WA", status: "open" });
});

test("quantity: 1–999 whole numbers, blank means 1", async () => {
  expect(["", undefined, "1", " 12 ", 999, "0", "1000", "2.5", "-3", "abc", "1e2"].map(parseQuantity))
    .toEqual([1, 1, 1, 12, 999, null, null, null, null, null, null]);
  expect(await createRequest(ids.buyer, { category: "parts", description: "Need breakers", quantity: "0" }))
    .toEqual({ error: "Quantity must be a whole number from 1 to 999." });
  expect(await createRequest(ids.buyer, { category: "parts", description: "Need breakers", quantity: "1000" })).toEqual({ error: expect.stringMatching(/^Quantity/) });
});

test("quantity and category travel with the request into the feed, offer notification and email", async () => {
  const r = await createRequest(ids.buyer, { category: "tools", description: "Need crimpers", quantity: "3" });
  if ("error" in r) throw new Error(r.error);
  expect((await getRequestForViewer(ids.buyer, r.id))?.request.quantity).toBe(3);
  expect((await listFeed(await viewer("stranger"))).find((x) => x.id === r.id)?.quantity).toBe(3);

  emails.mockClear();
  expect(await makeOffer(ids.s1, r.id, { price: "20", details: "Spare set", pickupSuburb: "Joondalup" })).toBeNull();
  expect(emails).toHaveBeenCalledWith("offer-received", expect.anything(), expect.objectContaining({ REQUEST: "Need crimpers", QUANTITY: "3" }), expect.any(String));
  const [n] = await db.select().from(notification)
    .where(and(eq(notification.userId, ids.buyer), eq(notification.href, `/exchange/requests/${r.id}`)));
  expect(n).toMatchObject({ kind: "offer-received", category: "tools" });
  expect((await listNotifications(ids.buyer)).find((x) => x.id === n.id)?.category).toBe("tools");
});

test("offer, accept, thread and messaging", async () => {
  const reqId = await post("buyer");
  expect(await makeOffer(ids.buyer, reqId, { price: "45", details: "New in box", pickupSuburb: "Subiaco" })).toMatch(/own request/);
  expect(await makeOffer(ids.s1, reqId, { price: "45.555", details: "New in box", pickupSuburb: "Joondalup" })).toMatch(/price/);
  expect(await makeOffer(ids.s1, reqId, { price: "45", details: "New in box", pickupSuburb: "<b>Narnia</b>" })).toMatch(/^Enter the pickup suburb/);
  emails.mockClear();
  expect(await makeOffer(ids.s1, reqId, { price: "45", details: "New in box", pickupSuburb: "joondalup" })).toBeNull();
  expect(emails).toHaveBeenCalledWith("offer-received", expect.objectContaining({ id: ids.buyer }), expect.objectContaining({ PRICE: "$45" }), expect.any(String));
  expect(await makeOffer(ids.s1, reqId, { price: "40", details: "Again", pickupSuburb: "Joondalup" })).toMatch(/already made an offer/);
  expect(await makeOffer(ids.s2, reqId, { price: "50.5", details: "Used, works", pickupSuburb: "Mandurah" })).toBeNull();

  const a = await offerOf(reqId, "s1");
  const b = await offerOf(reqId, "s2");
  expect(a.pickupSuburb).toBe("Joondalup WA 6027"); // a legacy plain name is stored as its label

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
  expect(t?.other).toEqual({ id: ids.s1, firstName: "s1", suburb: "Joondalup WA 6027", image: null, status: "verified" });
  expect(t?.messages.map((m) => m.body)).toEqual(["Can I grab it at 5?", "Sure"]);
  expect(await threadFor(ids.stranger, a.id)).toBeNull();
  const inbox = await listThreads(ids.s1);
  expect(inbox.find((x) => x.offerId === a.id)).toMatchObject({ otherFirstName: "buyer", lastMessage: "Sure", isBuyer: false, otherStatus: "verified" });

  // suspended mid-flow
  await db.update(user).set({ verificationStatus: "suspended" }).where(eq(user.id, ids.buyer));
  expect(await canAccessThread(ids.buyer, a.id)).toBe(false);
  expect(await sendMessage(ids.buyer, a.id, "still there?")).toBeTruthy();
  expect((await threadFor(ids.s1, a.id))?.other.status).toBe("suspended"); // MemberBadge shows nothing for a suspended member
  await db.update(user).set({ verificationStatus: "verified" }).where(eq(user.id, ids.buyer));
}, 90_000); // ~40 sequential round trips to Neon

test("chat before accepting: pending offers have a thread; the losing one turns read-only", async () => {
  const reqId = await post("buyer", "20A MCB  clips for a\nSquare D board");
  await makeOffer(ids.s1, reqId, { price: "40", details: "Box of 10", pickupSuburb: "Joondalup" });
  await makeOffer(ids.s2, reqId, { price: "35", details: "Loose ones", pickupSuburb: "Mandurah" });
  const a = await offerOf(reqId, "s1"), b = await offerOf(reqId, "s2");

  expect(await Promise.all(["buyer", "s1", "s2", "stranger"].map((k) => canAccessThread(ids[k], a.id)))).toEqual([true, true, false, false]);
  expect(await sendMessage(ids.stranger, a.id, "me too")).toBeTruthy();
  expect(await sendMessage(ids.s1, a.id, "Can do $35 if you pick up today")).toBeNull();
  expect(await sendMessage(ids.buyer, a.id, "Deal")).toBeNull();
  expect(await sendMessage(ids.buyer, b.id, "Are they Square D?")).toBeNull();
  expect(await threadFor(ids.s1, a.id)).toMatchObject({ status: "pending", isBuyer: false });
  expect((await listThreads(ids.buyer)).filter((t) => t.requestId === reqId).map((t) => t.status)).toEqual(["pending", "pending"]);

  await notifyNewMessage(a.id, ids.buyer, "Deal");
  expect((await listNotifications(ids.s1)).find((n) => n.href === `/exchange/threads/${a.id}`)?.title)
    .toBe('buyer sent you a message about "20A MCB clips for a…"');

  expect(await acceptOffer(ids.buyer, a.id)).toBeNull();
  expect(await sendMessage(ids.buyer, a.id, "See you at 5")).toBeNull();
  // the losing thread keeps its history but is read-only for both
  expect(await canAccessThread(ids.s2, b.id)).toBe(true);
  expect(await sendMessage(ids.s2, b.id, "Still keen?")).toBeTruthy();
  expect(await sendMessage(ids.buyer, b.id, "Sorry")).toBeTruthy();
  expect(await threadFor(ids.s2, b.id)).toMatchObject({ status: "closed", request: { closedByBuyer: false } });
  expect((await listThreads(ids.s2)).find((t) => t.offerId === b.id)?.status).toBe("closed");
}, 90_000);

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
  expect(wide[1]).toMatchObject({ suburb: "Joondalup WA 6027", buyerFirstName: "s1", offerCount: 0 });
  expect(Object.keys(wide[0])).not.toContain("email");
  expect((await feed("stranger", 999)).map((r) => r.id)).toEqual([near, mid]); // clamped to 50 km
  expect((await feed("buyer", 50)).map((r) => r.id)).toEqual([mid]); // own excluded
  expect(await listFeed({ id: ids.nosub, homeLat: null, homeLng: null })).toEqual([]);
});

test("feed radius: the request's stored suburb lat/lng against the viewer's home, just inside vs just outside", async () => {
  const v = await viewer("stranger");
  const KM_PER_DEG_LAT = (6371 * Math.PI) / 180; // due north, haversine distance is exactly this per degree
  const at = (km: number, description: string) => ({
    buyerId: ids.s1, category: "parts", description, region: "Test", suburb: "Edge", lat: v.homeLat! + km / KM_PER_DEG_LAT, lng: v.homeLng!,
  });
  const rows = await db.insert(exchangeRequest).values([at(9.95, "Just inside"), at(10.05, "Just outside")]).returning({ id: exchangeRequest.id });
  const [inside, outside] = rows.map((x) => x.id);
  const got = (await listFeed(v, { radiusKm: 10 })).map((x) => x.id);
  expect(got).toContain(inside);
  expect(got).not.toContain(outside);
});

test("feed pages by FEED_PAGE_SIZE with one look-ahead row; the Map gets the nearest FEED_MAP_LIMIT", async () => {
  // 31 requests at 0,0, far from any real member, so only these are in range of a viewer there
  await db.insert(exchangeRequest).values(Array.from({ length: FEED_PAGE_SIZE + 1 }, (_, i) => ({
    buyerId: ids.s1, category: "parts", description: `Paged ${i}`, region: "Test", suburb: "Nowhere", lat: 0, lng: i * 0.001,
  })));
  const v = { id: ids.stranger, homeLat: 0, homeLng: 0 };
  const [p1, p2, all] = [await listFeed(v, { page: 1 }), await listFeed(v, { page: 2 }), await listFeed(v)];
  expect(p1).toHaveLength(FEED_PAGE_SIZE + 1); // the extra row says a next page exists
  expect(p2.map((r) => r.description)).toEqual([`Paged ${FEED_PAGE_SIZE}`]);
  expect(all).toHaveLength(FEED_PAGE_SIZE + 1);
  expect(await listFeed(v, { page: 500 })).toEqual([]); // clamped to page 100
});

const reqRow = async (id: string) => (await db.select().from(exchangeRequest).where(eq(exchangeRequest.id, id)))[0];
const offerRow = async (id: string) => (await db.select().from(offer).where(eq(offer.id, id)))[0];
const kinds = () => emails.mock.calls.map((c) => c[0]);
const LIFECYCLE = "Need a 40A isolator";

/** A request with offers from `sellers`, the first one accepted. */
async function accepted(...sellers: string[]) {
  const reqId = await post("buyer", LIFECYCLE);
  for (const k of sellers) expect(await makeOffer(ids[k], reqId, { price: "40", details: "Spare one", pickupSuburb: "Perth" })).toBeNull();
  const { id: offerId } = await offerOf(reqId, sellers[0]);
  expect(await acceptOffer(ids.buyer, offerId)).toBeNull();
  return { reqId, offerId };
}

test("completion: first confirm asks the other, second completes", async () => {
  const { reqId, offerId } = await accepted("s1");
  expect(await confirmCompletion(ids.stranger, offerId)).toBeTruthy();
  expect(await cancelExchange(ids.stranger, offerId)).toBeTruthy();
  emails.mockClear();
  expect(await confirmCompletion(ids.buyer, offerId)).toBeNull();
  expect(await offerRow(offerId)).toMatchObject({ status: "accepted", buyerConfirmedAt: expect.any(Date), sellerConfirmedAt: null });
  expect(emails.mock.calls).toEqual([
    ["exchange-confirm-requested", expect.objectContaining({ id: ids.s1 }), { REQUEST: LIFECYCLE, QUANTITY: "1", OTHER: "buyer", THREAD_URL: expect.stringMatching(`/exchange/threads/${offerId}$`) }, `exchange-confirm/${offerId}`],
  ]);
  expect(await confirmCompletion(ids.buyer, offerId)).toBe("You've already confirmed this exchange.");

  emails.mockClear();
  expect(await confirmCompletion(ids.s1, offerId)).toBeNull();
  expect(await offerRow(offerId)).toMatchObject({ status: "completed", completedAt: expect.any(Date) });
  expect(await reqRow(reqId)).toMatchObject({ status: "completed", completedAt: expect.any(Date) });
  expect(emails.mock.calls.map((c) => [c[0], c[1].id, c[3]]).sort()).toEqual([
    ["exchange-completed", ids.buyer, `exchange-completed/${offerId}/${ids.buyer}`],
    ["exchange-completed", ids.s1, `exchange-completed/${offerId}/${ids.s1}`],
  ].sort());
  expect(await cancelExchange(ids.buyer, offerId)).toBe("This exchange is no longer active.");
  expect(await confirmCompletion(ids.s1, offerId)).toBe("This exchange is no longer active.");

  // completed: still a thread, still open for messages
  expect(await sendMessage(ids.s1, offerId, "Thanks!")).toBeNull();
  expect(await threadFor(ids.buyer, offerId)).toMatchObject({ status: "completed", completedAt: expect.any(Date), cancelledByMe: false });
  expect((await listThreads(ids.buyer)).find((t) => t.offerId === offerId)?.status).toBe("completed");
}, 60_000);

test("simultaneous confirms complete exactly once", async () => {
  const { offerId } = await accepted("s1");
  emails.mockClear();
  expect(await Promise.all([confirmCompletion(ids.buyer, offerId), confirmCompletion(ids.s1, offerId)])).toEqual([null, null]);
  expect((await offerRow(offerId)).status).toBe("completed");
  expect(kinds().filter((k) => k === "exchange-completed")).toHaveLength(2);
}, 60_000);

test("didn't go ahead: read-only thread, reopen revives the closed offers, accept again", async () => {
  const { reqId, offerId } = await accepted("s1", "s2");
  const other = await offerOf(reqId, "s2");
  expect(other.status).toBe("closed");
  expect(await cancelExchange(ids.s1, offerId, "x".repeat(301))).toMatch(/300/);
  expect(await reopenRequest(ids.buyer, reqId)).toBeTruthy(); // not cancelled yet

  emails.mockClear();
  expect(await cancelExchange(ids.s1, offerId, " Sold it elsewhere ")).toBeNull();
  expect(await offerRow(offerId)).toMatchObject({ status: "cancelled", cancelledBy: ids.s1, cancelReason: "Sold it elsewhere", cancelledAt: expect.any(Date) });
  expect((await reqRow(reqId)).status).toBe("cancelled");
  expect(emails.mock.calls).toEqual([
    ["exchange-cancelled", expect.objectContaining({ id: ids.buyer }), { REQUEST: LIFECYCLE, QUANTITY: "1", OTHER: "s1", THREAD_URL: expect.stringMatching(`/exchange/threads/${offerId}$`) }, `exchange-cancelled/${offerId}`],
  ]);
  expect(await cancelExchange(ids.buyer, offerId)).toBe("This exchange is no longer active.");

  expect(await canAccessThread(ids.buyer, offerId)).toBe(true);
  expect(await sendMessage(ids.buyer, offerId, "hello?")).toBeTruthy();
  expect(await threadFor(ids.s1, offerId)).toMatchObject({ status: "cancelled", cancelledByMe: true, cancelReason: "Sold it elsewhere" });
  expect((await listThreads(ids.buyer)).find((t) => t.offerId === offerId)?.status).toBe("cancelled");
  expect((await getRequestForViewer(ids.buyer, reqId))?.canReopen).toBe(true);
  expect((await getRequestForViewer(ids.s1, reqId))?.canReopen).toBe(false);

  expect(await reopenRequest(ids.s1, reqId)).toBeTruthy();
  emails.mockClear();
  expect(await reopenRequest(ids.buyer, reqId)).toBeNull();
  expect(await reqRow(reqId)).toMatchObject({ status: "open", acceptedAt: null });
  expect(await offerRow(other.id)).toMatchObject({ status: "pending", decidedAt: null });
  expect((await offerRow(offerId)).status).toBe("cancelled");
  expect(emails.mock.calls).toEqual([
    ["offer-reopened", expect.objectContaining({ id: ids.s2 }), { REQUEST: LIFECYCLE, QUANTITY: "1", REQUEST_URL: expect.stringMatching(`/exchange/requests/${reqId}$`) }, expect.stringMatching(`^offer-reopened/${other.id}/`)],
  ]);
  expect(await reopenRequest(ids.buyer, reqId)).toBeTruthy(); // already open

  expect(await acceptOffer(ids.buyer, other.id)).toBeNull(); // the index ignores the cancelled offer
  expect((await reqRow(reqId)).status).toBe("accepted");
}, 60_000);

test("close request: pending offers closed, can't be reopened", async () => {
  const reqId = await post("buyer", "Close this one");
  await makeOffer(ids.s1, reqId, { price: "40", details: "Spare one", pickupSuburb: "Perth" });
  await makeOffer(ids.s2, reqId, { price: "45", details: "Spare one", pickupSuburb: "Perth" });
  expect(await closeRequest(ids.s1, reqId)).toBeTruthy();
  emails.mockClear();
  expect(await closeRequest(ids.buyer, reqId)).toBeNull();
  expect(await reqRow(reqId)).toMatchObject({ status: "cancelled", closedAt: expect.any(Date) });
  expect((await db.select().from(offer).where(eq(offer.requestId, reqId))).map((o) => o.status)).toEqual(["closed", "closed"]);
  expect(kinds()).toEqual(["offer-closed", "offer-closed"]);
  expect((await getRequestForViewer(ids.buyer, reqId))?.canReopen).toBe(false);
  expect(await reopenRequest(ids.buyer, reqId)).toBe("This request can't be reopened.");
  expect(await closeRequest(ids.buyer, reqId)).toBe("This request is no longer open.");
}, 60_000);

test("unread, Seen, the bell and the new-message email throttle", async () => {
  const reqId = await post("buyer", "Need a 20A isolator, HPM");
  emails.mockClear();
  expect(await makeOffer(ids.s1, reqId, { price: "20", details: "Spare one", pickupSuburb: "Joondalup" })).toBeNull();
  const o = await offerOf(reqId, "s1");
  expect(emails.mock.calls[0][2]).toMatchObject({ REQUEST_URL: expect.stringMatching(new RegExp(`/exchange/requests/${reqId}$`)) });
  const bell = () => listNotifications(ids.buyer, 100);
  expect((await bell()).find((n) => n.kind === "offer-received")).toMatchObject({ href: `/exchange/requests/${reqId}`, readAt: null });
  expect(await acceptOffer(ids.buyer, o.id)).toBeNull();

  const unread = async (k: string) => (await listThreads(ids[k])).find((t) => t.offerId === o.id)?.unread;
  expect(await unread("buyer")).toBe(false);
  const href = `/exchange/threads/${o.id}`;
  const messageEmails = () => emails.mock.calls.filter((c) => c[0] === "new-message");
  emails.mockClear();

  expect(await sendMessage(ids.s1, o.id, "Still need it?")).toBeNull();
  await notifyNewMessage(o.id, ids.s1, "Still need it?");
  expect([await unread("buyer"), await unread("s1")]).toEqual([true, false]); // my own message isn't unread
  expect(await unreadThreadCount(ids.buyer)).toBeGreaterThanOrEqual(1);
  expect((await threadFor(ids.s1, o.id))?.seenByOther).toBe(false);
  expect(messageEmails()).toHaveLength(1);
  expect(messageEmails()[0][2]).toMatchObject({ OTHER: "s1", MESSAGE: "Still need it?", THREAD_URL: expect.stringMatching(new RegExp(`${href}$`)) });

  // within 30 minutes: the bell row is refreshed (still one), no second email
  expect(await sendMessage(ids.s1, o.id, "Hello?")).toBeNull();
  await notifyNewMessage(o.id, ids.s1, "Hello?");
  expect((await bell()).filter((n) => n.href === href && n.kind === "new-message")).toHaveLength(1);
  expect(messageEmails()).toHaveLength(1);

  // 30 minutes later: emails again, message truncated to 140
  await db.update(offer).set({ buyerMessageEmailAt: new Date(Date.now() - 31 * 60_000) }).where(eq(offer.id, o.id));
  await notifyNewMessage(o.id, ids.s1, "x".repeat(200));
  expect(messageEmails()).toHaveLength(2);
  expect(messageEmails()[1][2].MESSAGE).toHaveLength(140);

  await markThreadRead(ids.stranger, o.id); // not a participant: no-op
  expect(await unread("buyer")).toBe(true);
  await markThreadRead(ids.buyer, o.id);
  expect(await unread("buyer")).toBe(false);
  expect((await threadFor(ids.s1, o.id))?.seenByOther).toBe(true);
  expect((await bell()).find((n) => n.href === href)?.readAt).toBeInstanceOf(Date);

  // read markers are scoped to the owner
  const offerReceived = (await bell()).find((n) => n.kind === "offer-received" && n.href === `/exchange/requests/${reqId}`)!;
  await markNotificationRead(ids.s1, offerReceived.id);
  expect((await bell()).find((n) => n.id === offerReceived.id)?.readAt).toBeNull();
  await markNotificationRead(ids.buyer, offerReceived.id);
  expect((await bell()).find((n) => n.id === offerReceived.id)?.readAt).toBeInstanceOf(Date);
  await markAllNotificationsRead(ids.buyer);
  expect(await unreadNotificationCount(ids.buyer)).toBe(0);
  expect(await unreadNotificationCount(ids.s1)).toBeGreaterThan(0); // offer-accepted
}, 90_000);

test("pending members can offer and message (Unverified badge); declined and suspended members can't", async () => {
  const reqId = await post("buyer", "Need 10m of 2.5mm TPS");
  expect(await makeOffer(ids.pending, reqId, { price: "30", details: "Offcut roll", pickupSuburb: "Perth" })).toBeNull();
  const o = await offerOf(reqId, "pending");
  expect(await sendMessage(ids.pending, o.id, "Still need it?")).toBeNull();
  expect(await sendMessage(ids.buyer, o.id, "Yes please")).toBeNull();
  expect((await threadFor(ids.buyer, o.id))?.other.status).toBe("pending");
  expect((await getRequestForViewer(ids.buyer, reqId))?.offers.find((x) => x.id === o.id)?.sellerStatus).toBe("pending");
  for (const status of ["declined", "suspended"]) {
    await db.update(user).set({ verificationStatus: status }).where(eq(user.id, ids.pending));
    expect(await sendMessage(ids.pending, o.id, "hello?")).toBeTruthy();
    expect(await canAccessThread(ids.pending, o.id)).toBe(false);
    expect(await createRequest(ids.pending, { category: "parts", description: "Need a breaker" })).toEqual({ error: expect.stringMatching(/can't do that/) });
  }
  await db.update(user).set({ verificationStatus: "pending" }).where(eq(user.id, ids.pending));
  await closeRequest(ids.buyer, reqId);
}, 60_000);
