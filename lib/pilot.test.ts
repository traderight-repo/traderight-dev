import { afterAll, expect, test } from "vitest";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLog, feedback, invite, user, waitlist } from "@/db/schema";
import { auth } from "@/lib/auth";
import { expiryError, perthToday } from "@/lib/admin";
import { submitFeedback, FEEDBACK_PER_DAY } from "@/lib/feedback";
import { checkInvite, joinWaitlist, newCode } from "@/lib/invites";
import { runLicenceExpiry } from "@/lib/licence-expiry";
import { TERMS_VERSION } from "@/lib/terms";
import { testInvite } from "@/lib/test-invite";

const run = Date.now();
const codes: string[] = [];
const body = (n: string) => ({
  email: `test+${run}-p${n}@traderight.test`, password: "correct-horse-battery", name: `Pilot ${n}`,
  phone: "0400000000", licenceNumber: `PL${String(run).slice(-6)}${n}`, licenceState: "WA", homeRegion: "Peel",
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
  await db.delete(waitlist).where(like(waitlist.email, `test+${run}-%`));
  if (codes.length) await db.delete(invite).where(inArray(invite.code, codes));
});

test("sign-up needs a valid, unused invite and the current terms", async () => {
  const revoked = await addInvite({ revokedAt: new Date() });
  const expired = await addInvite({ expiresAt: new Date(Date.now() - 1000) });
  await expect(signUp("1", { termsVersion: TERMS_VERSION })).rejects.toThrow(/invite-only/);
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

test("waitlist validates and never reveals whether an email is already listed", async () => {
  const entry = { name: "Wait Lister", email: `test+${run}-w@traderight.test`, phone: "0400 000 000", suburb: "Subiaco" };
  expect(await joinWaitlist({ ...entry, suburb: "Atlantis" })).toMatch(/suburb/);
  expect(await joinWaitlist({ ...entry, email: "nope" })).toMatch(/email/);
  expect(await joinWaitlist(entry)).toBeNull();
  expect(await joinWaitlist({ ...entry, email: entry.email.toUpperCase() })).toBeNull();
  expect(await db.select().from(waitlist).where(eq(waitlist.email, entry.email))).toHaveLength(1);
});

test("licence expiry dates: real future dates only; Perth's date, not UTC's", () => {
  expect(perthToday(new Date("2026-12-10T16:30:00Z"))).toBe("2026-12-11"); // 00:30 in Perth
  expect(expiryError("")).toMatch(/expiry date/);
  expect(expiryError("2030-02-30")).toMatch(/expiry date/);
  expect(expiryError(perthToday())).toMatch(/expired/);
  expect(expiryError("2099-01-01")).toBeNull();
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

test("feedback: verified members only, length checked, capped per day", async () => {
  const res = await signUp("9", await testInvite());
  const id = res.user.id;
  expect(await submitFeedback(id, { message: "The map is slow", path: "/exchange/map" })).toMatch(/verified/i);
  await db.update(user).set({ verificationStatus: "verified" }).where(eq(user.id, id));
  expect(await submitFeedback(id, { message: "hi", path: "/exchange" })).toMatch(/5 to/);
  expect(await submitFeedback(id, { message: "The map is slow", path: "https://evil.test" })).toBeNull();
  const [row] = await db.select().from(feedback).where(eq(feedback.userId, id));
  expect(row.path).toBe("/exchange"); // a non-app path is replaced
  for (let i = 1; i < FEEDBACK_PER_DAY; i++) expect(await submitFeedback(id, { message: `Note number ${i}`, path: "/exchange" })).toBeNull();
  expect(await submitFeedback(id, { message: "One too many", path: "/exchange" })).toMatch(/tomorrow/);
}, 60_000);
