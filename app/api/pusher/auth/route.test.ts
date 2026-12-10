import { beforeEach, expect, test, vi } from "vitest";

const s = vi.hoisted(() => ({
  user: null as { id: string } | null,
  enabled: true,
  canAccess: vi.fn<(userId: string, offerId: string) => Promise<boolean>>(),
  authorize: vi.fn<(socketId: string, channel: string) => { auth: string }>(() => ({ auth: "key:sig" })),
}));
vi.mock("@/lib/access", () => ({ currentUser: async () => s.user }));
vi.mock("@/lib/exchange", () => ({ canAccessThread: s.canAccess }));
vi.mock("@/lib/realtime", async (importActual) => ({
  threadIdFromChannel: (await importActual<typeof import("@/lib/realtime")>()).threadIdFromChannel,
  get realtimeEnabled() { return s.enabled; },
  authorizeChannel: s.authorize,
}));

const { POST } = await import("./route");

const post = (channel: string) =>
  POST(new Request("http://x/api/pusher/auth", { method: "POST", body: new URLSearchParams({ socket_id: "1.2", channel_name: channel }) }));

beforeEach(() => {
  s.user = { id: "u1" };
  s.enabled = true;
  s.canAccess.mockReset().mockResolvedValue(false);
  s.authorize.mockClear();
});

test("401 without a session", async () => {
  s.user = null;
  expect((await post("private-thread-o1")).status).toBe(401);
});

test("503 when Pusher is not configured", async () => {
  s.enabled = false;
  expect((await post("private-thread-o1")).status).toBe(503);
});

test("403 for a channel that is not a thread, without checking access", async () => {
  expect((await post("private-user-u2")).status).toBe(403);
  expect(s.canAccess).not.toHaveBeenCalled();
});

test("403 for a thread the user can't access", async () => {
  expect((await post("private-thread-o1")).status).toBe(403);
  expect(s.canAccess).toHaveBeenCalledWith("u1", "o1");
  expect(s.authorize).not.toHaveBeenCalled();
});

test("signs the channel for a participant", async () => {
  s.canAccess.mockResolvedValue(true);
  const res = await post("private-thread-o1");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ auth: "key:sig" });
  expect(s.authorize).toHaveBeenCalledWith("1.2", "private-thread-o1");
});
