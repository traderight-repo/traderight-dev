import { afterAll, expect, test } from "vitest";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLog, feedback, invite, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { expiryError, perthToday } from "@/lib/admin";
import { submitFeedback, FEEDBACK_PER_DAY } from "@/lib/feedback";
import { checkInvite, newCode } from "@/lib/invites";
import { runLicenceExpiry } from "@/lib/licence-expiry";
import { TERMS_VERSION } from "@/lib/terms";
import { testInvite } from "@/lib/test-invite";

const run = Date.now();
const codes: string[] = [];
const body = (n: string) => ({
  email: `test+${run}-p${n}@traderight.test`, password: "correct-horse-battery", name: `Pilot ${n}`,
  phone: "0400000000", licenceNumber: `PL${String(run).slice(-6)}${n}`, licenceState: "WA", homeRegion: "WA",
});
const signUp = (n: string, extra: Record<string, unknown>) => auth.api.signUpEmail({ body: { ...body(n), ...extra } as ReturnType<typeof body> });
const addInvite = async (fields: Partial<typeof invite.$inferInsert> = {}) => {
  const code = newCode();
  codes.push(code);
  await db.insert(invite).values({ code, createdBy: "test", note: "test", expiresAt: new Date(Date.now() + 86_400_000), ...fields });
  return code;
};

afterAll(async () => {
  const ids = (await db.select({ id: user.id }).from(user).where(like(user.email, `test+${run}-%`))).map((u) => u.id);
  if (ids.length) {
    await db.delete(adminAuditLog).where(inArray(adminAuditLog.targetUserId, ids)); // test cleanup only
    await db.delete(user).where(inArray(user.id, ids));
  }
  if (codes.length) await db.delete(invite).where(inArray(invite.code, codes));
});

test("sign-up is open without a code; a given code must be valid and unused; terms are required", async () => {
  const revoked = await addInvite({ revokedAt: new Date() });
  const expired = await addInvite({ expiresAt: new Date(Date.now() - 1000) });
  await expect(signUp("0", {})).rejects.toThrow(/terms/);
  for (const [n, extra] of [["0", {}], ["10", { inviteCode: "  " }]] as const) {
    const open = await signUp(n, { ...extra, termsVersion: TERMS_VERSION });
    const [openRow] = await db.select().from(user).where(eq(user.id, open.user.id));
    expect(openRow.inviteCode).toBeNull(); // null, not "": the column is unique, so two code-less sign-ups must both fit
  }
  await expect(signUp("1", { termsVersion: TERMS_VERSION, inviteCode: "NOPE2345" })).rejects.toThrow(/isn't valid/);
  await expect(signUp("1", { termsVersion: TERMS_VERSION, inviteCode: revoked })).rejects.toThrow(/withdrawn/);
  await expect(signUp("1", { termsVersion: TERMS_VERSION, inviteCode: expired })).rejects.toThrow(/expired/);

  const code = await addInvite();
  await expect(signUp("1", { inviteCode: code })).rejects.toThrow(/terms/);
  const res = await signUp("1", { inviteCode: code.toLowerCase(), termsVersion: TERMS_VERSION }); // codes are case-insensitive
  const [row] = await db.select().from(user).where(eq(user.id, res.user.id));
  expect(row).toMatchObject({ inviteCode: code, termsVersion: TERMS_VERSION, verificationStatus: "pending" });
  expect(row.termsAcceptedAt).toBeInstanceOf(Date);

  expect(await checkInvite(code)).toMatch(/already been used/);
  await expect(signUp("2", { inviteCode: code, termsVersion: TERMS_VERSION })).rejects.toThrow(/already been used/);
}, 60_000);

test("two sign-ups racing on one code: the unique index lets only one in", async () => {
  const code = await addInvite();
  const results = await Promise.allSettled([
    signUp("3", { inviteCode: code, termsVersion: TERMS_VERSION }),
    signUp("4", { inviteCode: code, termsVersion: TERMS_VERSION }),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(await db.select().from(user).where(eq(user.inviteCode, code))).toHaveLength(1);
}, 60_000);

test("licence expiry dates: real dates from today to 10 years ahead; Perth's date, not UTC's", () => {
  expect(perthToday(new Date("2026-12-10T16:30:00Z"))).toBe("2026-12-11"); // 00:30 in Perth
  expect(expiryError("")).toMatch(/expiry date/);
  expect(expiryError("2030-02-30")).toMatch(/expiry date/);
  expect(expiryError(perthToday())).toBeNull(); // still valid on its expiry day
  expect(expiryError("2026-12-21", false, "2026-12-22")).toMatch(/expired. Decline/);
  expect(expiryError("2026-12-21", true, "2026-12-22")).toMatch(/suspend the member/); // a verified member can't be declined
  expect(expiryError("2036-12-22", false, "2026-12-22")).toBeNull();
  expect(expiryError("2036-12-23", false, "2026-12-22")).toMatch(/10 years/);
  expect(expiryError("9999-12-31")).toMatch(/10 years/);
});

test("expiry job warns once inside 30 days and moves expired members back to pending", async () => {
  const day = (offset: number) => new Date(Date.parse(perthToday()) + offset * 86_400_000).toISOString().slice(0, 10);
  const mk = async (n: string, expires: string, status = "verified") => {
    const res = await signUp(n, await testInvite());
    await db.update(user).set({ verificationStatus: status, licenceExpiresAt: expires }).where(eq(user.id, res.user.id));
    return res.user.id;
  };
  const soon = await mk("5", day(10));
  const later = await mk("6", day(90));
  const gone = await mk("7", day(-1));
  const suspended = await mk("8", day(-1), "suspended");

  await runLicenceExpiry();
  const get = async (id: string) => (await db.select().from(user).where(eq(user.id, id)))[0];
  expect((await get(soon)).licenceExpiryWarnedAt).toBeInstanceOf(Date);
  expect((await get(later)).licenceExpiryWarnedAt).toBeNull();
  expect((await get(gone)).verificationStatus).toBe("pending");
  expect((await get(suspended)).verificationStatus).toBe("suspended"); // only verified members expire
  const audit = await db.select().from(adminAuditLog).where(eq(adminAuditLog.targetUserId, gone));
  expect(audit).toMatchObject([{ adminId: "system", action: "expire" }]);

  const warnedAt = (await get(soon)).licenceExpiryWarnedAt;
  await runLicenceExpiry(); // a second run changes nothing for these members
  expect((await get(soon)).licenceExpiryWarnedAt).toEqual(warnedAt);
  expect(await db.select().from(adminAuditLog).where(eq(adminAuditLog.targetUserId, gone))).toHaveLength(1);
}, 60_000);

test("feedback: active members only, length checked, capped per day", async () => {
  const res = await signUp("9", await testInvite());
  const id = res.user.id;
  await db.update(user).set({ verificationStatus: "declined" }).where(eq(user.id, id));
  expect(await submitFeedback(id, { message: "The map is slow", path: "/exchange/map" })).toMatch(/can't do that/);
  await db.update(user).set({ verificationStatus: "pending" }).where(eq(user.id, id)); // pending members can send feedback
  expect(await submitFeedback(id, { message: "hi", path: "/exchange" })).toMatch(/5 to/);
  expect(await submitFeedback(id, { message: "The map is slow", path: "https://evil.test" })).toBeNull();
  const [row] = await db.select().from(feedback).where(eq(feedback.userId, id));
  expect(row.path).toBe("/exchange"); // a non-app path is replaced
  for (let i = 1; i < FEEDBACK_PER_DAY; i++) expect(await submitFeedback(id, { message: `Note number ${i}`, path: "/exchange" })).toBeNull();
  expect(await submitFeedback(id, { message: "One too many", path: "/exchange" })).toMatch(/tomorrow/);
}, 60_000);
