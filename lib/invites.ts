import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invite, user } from "@/db/schema";

// Sign-up is open; an invite code is optional. A given code is single-use, checked, and recorded for the
// funnel. The admin hands codes out by hand.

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
  if (!c) return "Enter your invite code.";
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

/** For /admin/invites: every code with who used it. */
export async function invitesOverview() {
  return db.select({ code: invite.code, email: invite.email, note: invite.note, createdAt: invite.createdAt, expiresAt: invite.expiresAt,
    revokedAt: invite.revokedAt, usedById: user.id, usedByName: user.name })
    .from(invite).leftJoin(user, eq(user.inviteCode, invite.code)).orderBy(desc(invite.createdAt)).limit(200);
}
