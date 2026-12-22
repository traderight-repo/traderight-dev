import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { eq, inArray } from "drizzle-orm";
import { del, head } from "@vercel/blob";
import { db } from "@/db";
import { adminAuditLog, licenceSubmission, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { latestReason, perthToday, reviewMember } from "@/lib/admin";
import { submitLicence } from "@/lib/verification";
import { sendStatusEmail } from "@/lib/email";
import { testInvite } from "@/lib/test-invite";

const run = Date.now();
const EXPIRY = `${Number(perthToday().slice(0, 4)) + 2}-06-30`;
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])], "licence.jpg");
const ids: string[] = [];
const keys: string[] = [];
let adminId = "", memberId = "", otherId = "";

async function signUp(tag: string, prefix: string) {
  const res = await auth.api.signUpEmail({
    body: { ...(await testInvite()),
      email: `test+${run}-${tag}@traderight.test`, password: "correct-horse-battery", name: `Test ${tag}`,
      phone: "0400000000", licenceNumber: `${prefix}${String(run).slice(-7)}`, licenceState: "WA", homeRegion: "WA",
    },
  });
  ids.push(res.user.id);
  return res.user.id;
}
const makeAdmin = (email: string) =>
  execFileSync("node", ["--env-file=.env.local", "scripts/make-admin.mjs", email], { encoding: "utf8", stdio: "pipe" });
const subs = () => db.select().from(licenceSubmission).where(eq(licenceSubmission.userId, memberId)).orderBy(licenceSubmission.submittedAt);
const audits = () => db.select().from(adminAuditLog).where(eq(adminAuditLog.targetUserId, memberId));
const status = async () => (await db.select().from(user).where(eq(user.id, memberId)))[0].verificationStatus;

beforeAll(async () => {
  [adminId, memberId, otherId] = await Promise.all([signUp("admin", "AA"), signUp("member", "MA"), signUp("other", "OA")]);
}, 60_000); // three password hashes against a cold DB

afterAll(async () => {
  if (keys.length) await del(keys).catch(() => {});
  // test cleanup only: the app itself never deletes audit rows
  if (ids.length) {
    await db.delete(adminAuditLog).where(inArray(adminAuditLog.targetUserId, ids));
    await db.delete(user).where(inArray(user.id, ids));
  }
});

test("make-admin promotes an existing account and fails clearly for unknown emails", () => {
  expect(makeAdmin(`test+${run}-admin@traderight.test`)).toMatch(/is now an admin/);
  expect(() => makeAdmin(`nobody-${run}@traderight.test`)).toThrow(/No account has the email/);
});

test("non-admins are rejected and nothing is written", async () => {
  expect(await submitLicence(memberId, jpeg())).toBeNull();
  expect(await reviewMember(otherId, memberId, "approve")).toMatch(/Only admins/);
  expect(await reviewMember(memberId, memberId, "approve")).toMatch(/Only admins/);
  expect(await status()).toBe("pending");
  expect(await audits()).toHaveLength(0);
});

test("decline needs a reason, keeps the photo, and the reason reaches the member", async () => {
  expect(await reviewMember(adminId, memberId, "decline", "  ")).toMatch(/reason/);
  expect(await reviewMember(adminId, memberId, "decline", "Photo is blurry")).toBeNull();
  const [sub] = await subs();
  keys.push(sub.storageKey!);
  expect(sub).toMatchObject({ outcome: "declined", purgedAt: null });
  expect(sub.reviewedAt).toBeInstanceOf(Date);
  expect((await head(sub.storageKey!)).size).toBeGreaterThan(0); // kept on decline
  expect(await status()).toBe("declined");
  expect(await latestReason(memberId, "decline")).toBe("Photo is blurry."); // punctuated: the member page runs on after it
  expect(await audits()).toHaveLength(1);
});

test("re-upload after decline opens a new submission and deletes the declined photo", async () => {
  expect(await submitLicence(memberId, jpeg())).toBeNull();
  const [declined, open] = await subs();
  keys.push(open.storageKey!);
  expect(declined.storageKey).toBeNull();
  expect(declined.purgedAt).toBeInstanceOf(Date);
  await expect(head(keys[0])).rejects.toThrow();
  expect(open.outcome).toBeNull();
  expect(await status()).toBe("pending");
});

test("approve purges the photo, verifies the member and writes one audit row", async () => {
  expect(await reviewMember(adminId, memberId, "approve", "", EXPIRY)).toBeNull();
  const open = (await subs())[1];
  expect(open).toMatchObject({ outcome: "approved", storageKey: null });
  expect(open.purgedAt).toBeInstanceOf(Date);
  await expect(head(keys[1])).rejects.toThrow();
  expect(await status()).toBe("verified");
  expect((await audits()).map((a) => a.action).sort()).toEqual(["approve", "decline"]);
  expect(await reviewMember(adminId, memberId, "approve", "", EXPIRY)).toMatch(/Can't approve/);
  // an admin whose page still showed "pending" lost a race: say so, not "can't decline a verified member"
  expect(await reviewMember(adminId, memberId, "decline", "Blurry", "", "pending")).toMatch(/just reviewed by someone else/);
});

test("suspend needs a reason; restore returns a previously verified member to verified", async () => {
  expect(await reviewMember(adminId, memberId, "suspend")).toMatch(/reason/);
  expect(await reviewMember(adminId, memberId, "suspend", "Abusive messages")).toBeNull();
  expect(await status()).toBe("suspended");
  expect(await latestReason(memberId, "suspend")).toBe("Abusive messages.");
  expect(await reviewMember(adminId, memberId, "restore")).toBeNull();
  expect(await status()).toBe("verified");
  const log = await audits();
  expect(log).toHaveLength(4);
  expect(log.every((a) => a.adminId === adminId)).toBe(true);
});

test("restoring a never-verified member puts them back to pending", async () => {
  expect(await reviewMember(adminId, otherId, "suspend", "Duplicate account")).toBeNull();
  expect(await reviewMember(adminId, otherId, "restore")).toBeNull();
  expect((await db.select().from(user).where(eq(user.id, otherId)))[0].verificationStatus).toBe("pending");
});

test("suspending a pending member deletes their photo and closes the submission; restore asks for a new one", async () => {
  const id = await signUp("susp", "SP");
  expect(await submitLicence(id, jpeg())).toBeNull();
  const [{ storageKey }] = await db.select().from(licenceSubmission).where(eq(licenceSubmission.userId, id));
  keys.push(storageKey!);
  expect(await reviewMember(adminId, id, "suspend", "Duplicate account")).toBeNull();
  const [sub] = await db.select().from(licenceSubmission).where(eq(licenceSubmission.userId, id));
  expect(sub).toMatchObject({ outcome: "suspended", storageKey: null });
  expect(sub.purgedAt).toBeInstanceOf(Date);
  await expect(head(storageKey!)).rejects.toThrow();
  expect(await reviewMember(adminId, id, "restore")).toBeNull();
  expect((await db.select().from(user).where(eq(user.id, id)))[0].verificationStatus).toBe("pending");
});

test("admin decisions email the member; rejected attempts send nothing", async () => {
  const send = vi.mocked(sendStatusEmail);
  send.mockClear();
  expect(await reviewMember(adminId, memberId, "suspend")).toMatch(/reason/); // rejected
  expect(await reviewMember(adminId, memberId, "suspend", "Spam")).toBeNull();
  expect(await reviewMember(adminId, memberId, "restore")).toBeNull();
  expect(send.mock.calls.map(([u, status, reason]) => [u.id, status, reason])).toEqual([
    [memberId, "suspended", "Spam."],
    [memberId, "restored", undefined],
  ]);
});

test("two admins approving at once: exactly one succeeds, one audit row, one email", async () => {
  const raceId = await signUp("race", "RA");
  expect(await submitLicence(raceId, jpeg())).toBeNull();
  const send = vi.mocked(sendStatusEmail);
  send.mockClear();
  const results = await Promise.all([
    reviewMember(adminId, raceId, "approve", "", EXPIRY),
    reviewMember(adminId, raceId, "approve", "", EXPIRY),
  ]);
  expect(results.filter((r) => r === null)).toHaveLength(1);
  expect(results.find((r) => r !== null)).toMatch(/just reviewed by someone else|Can.t approve|no licence photo/); // which check catches the loser depends on timing
  expect(await db.select().from(adminAuditLog).where(eq(adminAuditLog.targetUserId, raceId))).toHaveLength(1);
  expect((await db.select().from(user).where(eq(user.id, raceId)))[0].verificationStatus).toBe("verified");
  expect(send).toHaveBeenCalledTimes(1);
});
