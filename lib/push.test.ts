import { beforeEach, expect, test, vi } from "vitest";

// the real lib/push (vitest.setup mocks sendPush globally) against a mocked web-push and an in-memory db
const s = vi.hoisted(() => ({ subs: [] as { id: string; endpoint: string; p256dh: string; auth: string }[], deleted: 0, dbUp: true }));
vi.mock("web-push", () => ({ sendNotification: vi.fn() }));
vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => { if (!s.dbUp) throw new Error("db down"); return s.subs; } }) }),
    delete: () => ({ where: async () => { s.deleted++; } }),
  },
}));

const { sendNotification } = await import("web-push");
const send = vi.mocked(sendNotification);

async function load(keys: boolean) {
  vi.resetModules();
  vi.stubEnv("VAPID_PUBLIC_KEY", keys ? "pub" : "");
  vi.stubEnv("VAPID_PRIVATE_KEY", keys ? "priv" : "");
  vi.stubEnv("EMAIL_FROM", "TradeRight <hello@app.test>");
  return vi.importActual<typeof import("@/lib/push")>("@/lib/push");
}

beforeEach(() => {
  send.mockReset();
  s.subs = [{ id: "a", endpoint: "https://push.test/a", p256dh: "k", auth: "x" }, { id: "b", endpoint: "https://push.test/b", p256dh: "k", auth: "x" }];
  s.deleted = 0;
  s.dbUp = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test("sendPush: every device gets the payload; a 410 deletes that subscription, a 500 keeps it", async () => {
  const { sendPush } = await load(true);
  send.mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 }))
    .mockRejectedValueOnce(Object.assign(new Error("oops"), { statusCode: 500 }));
  await expect(sendPush("u1", { title: "t", href: "/exchange" })).resolves.toBeUndefined();
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0][1]).toBe(JSON.stringify({ title: "t", href: "/exchange" }));
  expect(send.mock.calls[0][2]?.vapidDetails?.subject).toBe("mailto:hello@app.test");
  expect(s.deleted).toBe(1);
});

test("sendPush: never throws when the db is down, and does nothing without VAPID keys", async () => {
  s.dbUp = false;
  await expect((await load(true)).sendPush("u1", { title: "t", href: "/" })).resolves.toBeUndefined();
  s.dbUp = true;
  await (await load(false)).sendPush("u1", { title: "t", href: "/" });
  expect(send).not.toHaveBeenCalled();
});

test("parseSubscription: only an https endpoint with both keys", async () => {
  const { parseSubscription } = await load(true);
  const ok = { endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "p", auth: "a" } };
  expect(parseSubscription(ok)).toEqual(ok);
  expect(parseSubscription({ ...ok, endpoint: "http://evil.test/x" })).toBeNull();
  expect(parseSubscription({ ...ok, endpoint: "not a url" })).toBeNull();
  expect(parseSubscription({ ...ok, keys: { p256dh: "p", auth: "" } })).toBeNull();
  expect(parseSubscription({ endpoint: ok.endpoint })).toBeNull();
  expect(parseSubscription(null)).toBeNull();
});
