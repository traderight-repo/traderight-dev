import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invite, user, waitlist } from "@/db/schema";
import { sendTemplate } from "@/lib/email";
import { findSuburb } from "@/lib/suburbs";

// Pilot access: a member registers with a single-use invite code. The admin hands codes out by hand or
// invites people from the waitlist by email.

export const INVITE_DAYS = 14;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I; 32 symbols, so a byte % 32 is unbiased

export function newCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ALPHABET[b % 32]).join("");
}

export const normaliseCode = (code: unknown) => (typeof code === "string" ? code.trim().toUpperCase() : "");

/**
 * Why this code can't be used to register, or null if it can. Advisory for the form and the sign-up hook;
 * the unique index on user.invite_code is what stops two sign-ups sharing one code.
 */
export async function checkInvite(code: unknown): Promise<string | null> {
  const c = normaliseCode(code);
  if (!c) return "TradeExchange is invite-only during the Perth pilot. Enter your invite code.";
  const [row] = await db.select({ expiresAt: invite.expiresAt, revokedAt: invite.revokedAt, usedBy: user.id })
    .from(invite).leftJoin(user, eq(user.inviteCode, invite.code)).where(eq(invite.code, c));
  if (!row) return "That invite code isn't valid. Check it and try again.";
  if (row.usedBy) return "This invite has already been used.";
  if (row.revokedAt) return "This invite has been withdrawn.";
  if (row.expiresAt < new Date()) return "This invite has expired. Ask us for a new one.";
  return null;
}

async function isAdmin(id: string) {
  const [caller] = await db.select({ role: user.role }).from(user).where(eq(user.id, id));
  return caller?.role === "admin";
}

const expiry = () => new Date(Date.now() + INVITE_DAYS * 86_400_000);

/** Admin makes `count` codes to hand out by hand. Returns the codes, or an error message. */
export async function createInvites(adminId: string, count: number, note: string): Promise<string[] | string> {
  if (!(await isAdmin(adminId))) return "Only admins can do that.";
  if (!Number.isInteger(count) || count < 1 || count > 50) return "Make 1 to 50 codes at a time.";
  const rows = Array.from({ length: count }, () => ({ code: newCode(), note: note.trim().slice(0, 200) || null, createdBy: adminId, expiresAt: expiry() }));
  await db.insert(invite).values(rows);
  return rows.map((r) => r.code);
}

/** Admin withdraws a code nobody has used yet. Returns an error message, or null. */
export async function revokeInvite(adminId: string, code: string): Promise<string | null> {
  if (!(await isAdmin(adminId))) return "Only admins can do that.";
  if ((await checkInvite(code)) === "This invite has already been used.") return "This invite has already been used.";
  await db.update(invite).set({ revokedAt: new Date() }).where(and(eq(invite.code, normaliseCode(code)), isNull(invite.revokedAt)));
  return null;
}

export const inviteUrl = (code: string) => `${process.env.BETTER_AUTH_URL}/register?code=${code}`;

/**
 * Admin invites waitlisted people: one code each, emailed after it is stored. People already invited are
 * skipped. Returns how many were invited, or an error message.
 */
export async function inviteFromWaitlist(adminId: string, ids: string[]): Promise<number | string> {
  if (!(await isAdmin(adminId))) return "Only admins can do that.";
  if (!ids.length) return "Choose who to invite.";
  const people = await db.select().from(waitlist).where(and(inArray(waitlist.id, ids), isNull(waitlist.inviteCode)));
  for (const p of people) {
    const code = newCode();
    await db.batch([
      db.insert(invite).values({ code, email: p.email, createdBy: adminId, expiresAt: expiry() }),
      db.update(waitlist).set({ inviteCode: code }).where(and(eq(waitlist.id, p.id), isNull(waitlist.inviteCode))),
    ]);
    try {
      await sendTemplate(p.email, "pilot-invite", { NAME: p.name, INVITE_URL: inviteUrl(code), DAYS: String(INVITE_DAYS) }, `invite/${code}`);
    } catch (e) {
      // the code is stored and shown on /admin/invites, so the admin can still send the link by hand
      console.error("invite email failed", p.id, e);
    }
  }
  return people.length;
}

/** Someone without an account asks to join. Returns an error message, or null (also when already listed). */
export async function joinWaitlist(input: { name: unknown; email: unknown; phone: unknown; suburb: unknown }): Promise<string | null> {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const name = str(input.name), email = str(input.email).toLowerCase(), phone = str(input.phone);
  const suburb = findSuburb(str(input.suburb));
  if (name.length < 2 || name.length > 100) return "Enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return "Enter a valid email address.";
  if (!/^[\d +()-]{8,20}$/.test(phone)) return "Enter a valid phone number.";
  if (!suburb) return "Choose your suburb from the list.";
  // same answer whether or not the email is already listed, so the form can't be used to look up emails
  await db.insert(waitlist).values({ name, email, phone, suburb: suburb.name }).onConflictDoNothing();
  return null;
}

/** For /admin/invites: every code with who used it, and the waitlist (not yet invited first). */
export async function invitesOverview() {
  const [codes, people] = await Promise.all([
    db.select({ code: invite.code, email: invite.email, note: invite.note, createdAt: invite.createdAt, expiresAt: invite.expiresAt,
      revokedAt: invite.revokedAt, usedById: user.id, usedByName: user.name })
      .from(invite).leftJoin(user, eq(user.inviteCode, invite.code)).orderBy(desc(invite.createdAt)).limit(200),
    db.select().from(waitlist).orderBy(asc(waitlist.inviteCode), asc(waitlist.createdAt)).limit(500),
  ]);
  return { codes, people };
}
