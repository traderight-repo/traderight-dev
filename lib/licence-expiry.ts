import { sql } from "drizzle-orm";
import { db } from "@/db";
import { perthToday } from "@/lib/admin";
import { sendTemplate } from "@/lib/email";

export const WARN_DAYS = 30;

type Lapsing = { id: string; email: string; name: string; licence_expires_at: string };

const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

async function send(template: string, to: Lapsing, key: string) {
  try {
    await sendTemplate(to.email, template, { NAME: to.name, EXPIRES: to.licence_expires_at, LICENCE_URL: `${process.env.BETTER_AUTH_URL}/licence` }, key);
  } catch (e) {
    console.error("licence expiry email failed", template, to.id, e); // never stops the run
  }
}

/**
 * Daily job (Vercel cron). Warns verified members once when their licence expires within 30 days, and moves
 * members whose licence has expired back to pending (they re-upload and an admin re-verifies, as at sign-up).
 * Each step is one statement with its status guard, so overlapping runs can't double-warn or double-expire.
 */
export async function runLicenceExpiry(today = perthToday()) {
  const warned = await db.execute<Lapsing>(sql`
    update "user" set licence_expiry_warned_at = now()
    where verification_status = 'verified' and licence_expiry_warned_at is null
      and licence_expires_at >= ${today} and licence_expires_at <= ${addDays(today, WARN_DAYS)}
    returning id, email, name, licence_expires_at::text`);
  for (const m of warned.rows) await send("licence-expiring", m, `licence-expiring/${m.id}/${m.licence_expires_at}`);

  // status change and audit row in one statement; "system" marks an automatic action in the audit trail
  const expired = await db.execute<Lapsing>(sql`
    with x as (
      update "user" set verification_status = 'pending'
      where verification_status = 'verified' and licence_expires_at < ${today}
      returning id, email, name, licence_expires_at::text
    ), a as (
      insert into admin_audit_log (id, admin_id, target_user_id, action, reason)
      select gen_random_uuid()::text, 'system', id, 'expire', 'Licence expired on ' || licence_expires_at from x
    )
    select * from x`);
  for (const m of expired.rows) await send("licence-expired", m, `licence-expired/${m.id}/${m.licence_expires_at}`);

  return { warned: warned.rows.length, expired: expired.rows.length };
}
