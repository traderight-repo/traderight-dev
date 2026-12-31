import { beforeEach, expect, test, vi } from "vitest";
import { notifyUser } from "@/lib/realtime";
import { sendExchangeEmail } from "@/lib/email";
import { sendPush } from "@/lib/push";

// no DB: every query fails, to prove notify/notifyNewMessage swallow it (DB-backed behaviour is in exchange.test.ts)
const s = vi.hoisted(() => ({ dbUp: false }));
vi.mock("@/db", () => {
  const fail = () => { throw new Error("db down"); };
  const row = { id: "n1", kind: "offer-closed", title: "t", href: "/exchange/requests/r1", createdAt: new Date() };
  const insert = () => (s.dbUp ? { values: () => ({ returning: async () => [row] }) } : fail());
  return { db: { insert, select: fail, update: fail } };
});

const { notify, notifyNewMessage, snippet } = await import("@/lib/notifications");
const to = { id: "u1", email: "sparky@traderight.test", name: "Test Sparky" };
const emails = vi.mocked(sendExchangeEmail);
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  emails.mockClear();
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});

test("notify: a failed insert is logged, never thrown, and the email still goes out with its deep link", async () => {
  vi.stubEnv("BETTER_AUTH_URL", "https://app.test");
  await expect(notify(to, "offer-accepted", {
    title: "t", href: "/exchange/threads/o1", emailVars: { REQUEST: "r", BUYER: "b" }, emailKey: "offer-accepted/o1",
  })).resolves.toBeUndefined();
  expect(log).toHaveBeenCalled();
  expect(emails).toHaveBeenCalledWith("offer-accepted", to, { REQUEST: "r", BUYER: "b", THREAD_URL: "https://app.test/exchange/threads/o1" }, "offer-accepted/o1");
  vi.unstubAllEnvs();
});

test("notify: request links use REQUEST_URL; email: false or no key sends nothing", async () => {
  await notify(to, "offer-closed", { title: "t", href: "/exchange/requests/r1", emailVars: { REQUEST: "r" }, emailKey: "k" });
  expect(emails.mock.calls[0][2]).toHaveProperty("REQUEST_URL", expect.stringMatching(/\/exchange\/requests\/r1$/));
  emails.mockClear();
  await notify(to, "offer-closed", { title: "t", href: "/x", emailKey: "k", email: false });
  await notify(to, "licence-approved", { title: "t", href: "/exchange", emailKey: "k" });
  expect(emails).not.toHaveBeenCalled();
});

test("notify: a Pusher failure (rejecting trigger) can't break it", async () => {
  s.dbUp = true;
  vi.mocked(notifyUser).mockRejectedValueOnce(new Error("pusher down"));
  await expect(notify(to, "offer-closed", { title: "t", href: "/exchange/requests/r1", emailKey: "k" })).resolves.toBeUndefined();
  expect(notifyUser).toHaveBeenCalledWith("u1", expect.objectContaining({ id: "n1" }));
  expect(emails).toHaveBeenCalledTimes(1);
  s.dbUp = false;
});

test("notifyNewMessage never throws", async () => {
  await expect(notifyNewMessage("o1", "u1", "hi")).resolves.toBeUndefined();
  expect(log).toHaveBeenCalled();
  expect(emails).not.toHaveBeenCalled();
});

test("snippet: trims, collapses whitespace, cuts with … only when longer", () => {
  expect(snippet("  20A MCB clips\n for  the board ")).toBe("20A MCB clips for th…");
  expect(snippet("20A MCB clips for a board")).toBe("20A MCB clips for a…"); // no space before the …
  expect(snippet("exactly twenty chars")).toBe("exactly twenty chars");
  expect(snippet("short")).toBe("short");
  expect(snippet("abcdef", 3)).toBe("abc…");
});

test("notify: pushes the bell's title and link to the member's devices, even when the insert fails", async () => {
  vi.mocked(sendPush).mockClear();
  await notify(to, "offer-closed", { title: "Offer closed", href: "/exchange/requests/r1" });
  expect(sendPush).toHaveBeenCalledWith("u1", { title: "Offer closed", href: "/exchange/requests/r1" });
});
