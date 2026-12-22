import { afterAll, expect, test, vi } from "vitest";
import { eq, like } from "drizzle-orm";
import { auth, LICENCE_TAKEN } from "@/lib/auth";
import { db } from "@/db";
import { user } from "@/db/schema";
import { sendTemplate } from "@/lib/email";
import { testInvite } from "@/lib/test-invite";

const run = Date.now();
const email = (n: string) => `test+${run}-${n}@traderight.test`;
const body = async (n: string) => ({
  ...(await testInvite()),
  email: email(n),
  password: "correct-horse-battery",
  name: "Test Sparky",
  phone: "0400000000",
  licenceNumber: `EW${String(run).slice(-6)}${n}`,
  licenceState: "WA",
  homeRegion: "WA",
});
const find = async (n: string) =>
  (await db.select().from(user).where(eq(user.email, email(n))))[0];

afterAll(() => db.delete(user).where(like(user.email, `test+${run}-%`)));

test("sign-up creates a pending member", async () => {
  await auth.api.signUpEmail({ body: await body("1") });
  const row = await find("1");
  expect(row.verificationStatus).toBe("pending");
  expect(row.role).toBe("member");
});

test("sign-up sends the verify-email template with a link", async () => {
  await auth.api.signUpEmail({ body: await body("7") });
  expect(sendTemplate).toHaveBeenCalledWith(
    email("7"), "verify-email",
    expect.objectContaining({ NAME: "Test Sparky", VERIFY_URL: expect.stringContaining("/verify-email?token=") }),
    expect.stringMatching(/^verify\//),
  );
});

test("password reset request sends the reset-password template with the token link", async () => {
  await auth.api.signUpEmail({ body: await body("8") });
  await auth.api.requestPasswordReset({ body: { email: email("8"), redirectTo: "/reset-password" } });
  const call = vi.mocked(sendTemplate).mock.calls.find((c) => c[1] === "reset-password" && c[0] === email("8"));
  const token = call![3].replace(/^reset\//, "");
  expect(call![2]).toEqual({ NAME: "Test Sparky", RESET_URL: expect.stringContaining(`/reset-password/${token}?callbackURL=`) });
});

test("password reset for an unknown email sends nothing and does not error", async () => {
  const email = `test+${run}-nobody@traderight.test`;
  await expect(auth.api.requestPasswordReset({ body: { email } })).resolves.toMatchObject({ status: true });
  expect(vi.mocked(sendTemplate).mock.calls.some((c) => c[0] === email)).toBe(false);
});

test("sign-up cannot self-set verification status", async () => {
  const rejected = await auth.api
    // @ts-expect-error input:false field — simulating a forged request
    .signUpEmail({ body: { ...(await body("2")), verificationStatus: "verified" } })
    .then(() => false, () => true);
  const row = await find("2");
  expect(rejected || row?.verificationStatus === "pending").toBe(true);
});

test("duplicate licence number is rejected with a clear error", async () => {
  // body("1") was registered above; same licence, different email, spaced/lowercase input
  const dupe = { ...(await body("3")), licenceNumber: (await body("1")).licenceNumber.toLowerCase().replace("ew", "ew ") };
  await expect(auth.api.signUpEmail({ body: dupe })).rejects.toThrow(LICENCE_TAKEN);
  expect(await find("3")).toBeUndefined();
});

test("direct API sign-up still enforces member rules", async () => {
  await expect(auth.api.signUpEmail({ body: { ...(await body("4")), licenceState: "XX" } })).rejects.toThrow(/state/);
  expect(await find("4")).toBeUndefined();
});

test("a member outside WA can sign up; the suburb sets their state and centroid", async () => {
  await auth.api.signUpEmail({ body: { ...(await body("5")), licenceState: "", homeRegion: "", homeSuburb: "richmond vic 3121" } });
  expect(await find("5")).toMatchObject({
    homeSuburb: "Richmond VIC 3121", homeRegion: "VIC", licenceState: "VIC", homeLat: expect.any(Number), verificationStatus: "pending",
  });
});

test("a member can't change sign-up-only fields through /update-user, but can still change their name", async () => {
  const { headers: res } = await auth.api.signUpEmail({ body: await body("9"), returnHeaders: true });
  const headers = new Headers({ cookie: res.getSetCookie().map((c) => c.split(";")[0]).join("; ") });
  const before = await find("9");
  for (const field of ["licenceNumber", "phone", "homeSuburb", "homeRegion", "licenceState", "inviteCode", "termsVersion"]) {
    await expect(auth.api.updateUser({ headers, body: { [field]: "Hacked" } })).rejects.toThrow(/can't be changed/);
  }
  expect(await find("9")).toMatchObject({ licenceNumber: before.licenceNumber, phone: before.phone, homeRegion: before.homeRegion });
  await auth.api.updateUser({ headers, body: { name: "Renamed Sparky" } });
  expect((await find("9")).name).toBe("Renamed Sparky");
});
