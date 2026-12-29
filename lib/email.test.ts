import { beforeEach, expect, test, vi } from "vitest";

// test the real module against a mocked Resend client (vitest.setup mocks @/lib/email globally)
vi.unmock("@/lib/email");
const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({ Resend: class { emails = { send }; } }));

const { sendStatusEmail, sendExchangeEmail, sendTemplate } = await import("@/lib/email");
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
    expect.objectContaining({ to: member.email, template: { id: template, variables: expect.objectContaining({ NAME: "Test Sparky" }) } }),
    { idempotencyKey: `status/u1/${status}/${at.getTime()}` },
  );
});

test("decline passes the reason", async () => {
  await sendStatusEmail(member, "declined", "Photo is blurry", at);
  expect(send.mock.calls[0][0].template.variables).toEqual({ NAME: "Test Sparky", REASON: "Photo is blurry", LICENCE_URL: `${process.env.BETTER_AUTH_URL}/licence` });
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

test.each([
  ["offer-received", { PRICE: "$45.50", REQUEST: "2x RCBO" }],
  ["offer-accepted", { REQUEST: "2x RCBO", BUYER: "Alex" }],
  ["offer-closed", { REQUEST: "2x RCBO" }],
  ["offer-reopened", { REQUEST: "2x RCBO" }],
  ["exchange-confirm-requested", { REQUEST: "2x RCBO", OTHER: "Alex" }],
  ["exchange-completed", { REQUEST: "2x RCBO", OTHER: "Alex" }],
  ["exchange-cancelled", { REQUEST: "2x RCBO", OTHER: "Alex" }],
] as const)("%s sends its template with NAME and the key", async (kind, vars) => {
  await sendExchangeEmail(kind, member, vars, `${kind}/o1`);
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({ to: member.email, template: { id: kind, variables: { NAME: "Test Sparky", ...vars } } }),
    { idempotencyKey: `${kind}/o1` },
  );
});

test("exchange email truncates REQUEST to 80 chars", async () => {
  await sendExchangeEmail("offer-closed", member, { REQUEST: "x".repeat(200) }, "offer-closed/o1");
  expect(send.mock.calls[0][0].template.variables.REQUEST).toHaveLength(80);
});

test("a failed exchange email is logged, never thrown", async () => {
  send.mockResolvedValue({ data: null, error: { statusCode: 400, message: "bad template" } });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(sendExchangeEmail("offer-accepted", member, { REQUEST: "r", BUYER: "b" }, "k")).resolves.toBeUndefined();
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});

test("member-written values are HTML-escaped before they reach the template", async () => {
  await sendExchangeEmail("offer-closed", { ...member, name: "<b>Bob</b>" }, { REQUEST: `"x" & 'y' <img src=x>` }, "k");
  expect(send.mock.calls[0][0].template.variables).toEqual({
    NAME: "&lt;b&gt;Bob&lt;/b&gt;", REQUEST: "&quot;x&quot; &amp; &#39;y&#39; &lt;img src=x&gt;",
  });
});

test("app-built *_URL values are not escaped", async () => {
  await sendTemplate("a@b.test", "t", { RESET_URL: "https://x.test/r?token=1&a=b", NAME: "A&B" }, "k");
  expect(send.mock.calls[0][0].template.variables).toEqual({ RESET_URL: "https://x.test/r?token=1&a=b", NAME: "A&amp;B" });
});
