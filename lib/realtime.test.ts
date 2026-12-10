import { expect, test, vi } from "vitest";

// the real module with no Pusher keys (vitest.setup mocks notifyThread globally)
vi.unmock("@/lib/realtime");
const trigger = vi.hoisted(() => vi.fn());
vi.mock("pusher", () => ({ default: class { trigger = trigger; } }));
for (const k of ["PUSHER_APP_ID", "PUSHER_SECRET", "NEXT_PUBLIC_PUSHER_KEY", "NEXT_PUBLIC_PUSHER_CLUSTER"]) vi.stubEnv(k, "");

const { realtimeEnabled, notifyThread, threadIdFromChannel, authorizeChannel } = await import("@/lib/realtime");

test.each([
  ["private-thread-abc123", "abc123"],
  ["private-thread-6f1c2d3e-0000-4a5b-9c8d-123456789abc", "6f1c2d3e-0000-4a5b-9c8d-123456789abc"],
  ["private-thread-", null],
  ["thread-abc", null],
  ["presence-thread-abc", null],
  ["private-thread-abc/def", null],
  ["private-thread-abc ", null],
  ["xprivate-thread-abc", null],
])("threadIdFromChannel(%j) is %j", (channel, id) => {
  expect(threadIdFromChannel(channel)).toBe(id);
});

test("without keys realtime is off and notifyThread is a no-op", async () => {
  expect(realtimeEnabled).toBe(false);
  await expect(notifyThread("o1", { id: "m1", senderId: "u1", body: "hi", createdAt: new Date() })).resolves.toBeUndefined();
  expect(trigger).not.toHaveBeenCalled();
  expect(() => authorizeChannel("1.2", "private-thread-o1")).toThrow();
});
