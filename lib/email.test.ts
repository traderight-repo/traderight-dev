import { beforeEach, expect, test, vi } from "vitest";

// test the real module against a mocked Resend client (vitest.setup mocks @/lib/email globally)
vi.unmock("@/lib/email");
const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({ Resend: class { emails = { send }; } }));

const { sendStatusEmail } = await import("@/lib/email");
const member = { id: "u1", email: "sparky@traderight.test", name: "Test Sparky" };
const at = new Date("2026-12-01T00:00:00Z");

beforeEach(() => {
  send.mockReset();
  send.mockResolvedValue({ data: { id: "e1" }, error: null });
});

test.each([
  ["approved", "licence-approved"],
  ["declined", "licence-declined"],
  ["suspended", "account-suspended"],
  ["restored", "account-restored"],
] as const)("%s sends the %s template", async (status, template) => {
  await sendStatusEmail(member, status, undefined, at);
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({ to: member.email, template: { id: template, variables: { NAME: "Test Sparky" } } }),
    { idempotencyKey: `status/u1/${status}/${at.getTime()}` },
  );
});

test("decline passes the reason", async () => {
  await sendStatusEmail(member, "declined", "Photo is blurry", at);
  expect(send.mock.calls[0][0].template.variables).toEqual({ NAME: "Test Sparky", REASON: "Photo is blurry" });
});

test("same decision reuses the key; a later decision gets a new one", async () => {
  await sendStatusEmail(member, "declined", "a", at);
  await sendStatusEmail(member, "declined", "a", at);
  await sendStatusEmail(member, "declined", "b", new Date(at.getTime() + 60_000));
  const keys = send.mock.calls.map((c) => c[1].idempotencyKey);
  expect(keys[0]).toBe(keys[1]);
  expect(keys[2]).not.toBe(keys[0]);
});

test("a failed send is logged, never thrown", async () => {
  send.mockResolvedValue({ data: null, error: { statusCode: 400, message: "domain not verified" } });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(sendStatusEmail(member, "approved", undefined, at)).resolves.toBeUndefined();
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
