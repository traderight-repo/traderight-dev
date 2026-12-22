import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRequest, invite, licenceSubmission as s, user } from "@/db/schema";

export const SLA_HOURS = 48;

/**
 * Verification metrics for reviews made in [from, to): median hours from submission to approval and
 * approved/declined counts. `waiting` and `overdue` (waiting > 48h) are the queue as it stands now.
 */
export async function verificationMetrics(from: Date, to: Date) {
  const reviewed = and(gte(s.reviewedAt, from), lt(s.reviewedAt, to));
  const approved = and(eq(s.outcome, "approved"), reviewed);
  const [row] = await db
    .select({
      medianHoursToVerify: sql`percentile_cont(0.5) within group (order by extract(epoch from ${s.reviewedAt} - ${s.submittedAt}) / 3600) filter (where ${approved})`.mapWith(Number), // drizzle skips the mapper for null (no approvals)
      approved: sql`count(*) filter (where ${approved})`.mapWith(Number),
      declined: sql`count(*) filter (where ${and(eq(s.outcome, "declined"), reviewed)})`.mapWith(Number),
      waiting: sql`count(*) filter (where ${isNull(s.outcome)})`.mapWith(Number),
      overdue: sql`count(*) filter (where ${isNull(s.outcome)} and ${s.submittedAt} < now() - make_interval(hours => ${SLA_HOURS}))`.mapWith(Number),
    })
    .from(s);
  return row as { medianHoursToVerify: number | null; approved: number; declined: number; waiting: number; overdue: number };
}

export type MetricsRange = "7d" | "30d" | "all";
const RANGE_DAYS: Record<MetricsRange, number | null> = { "7d": 7, "30d": 30, all: null };

// test sign-ups (and Resend's test/simulated inboxes) share the database; they never count towards the pilot's numbers
const real = (email: unknown) => sql`(${email} not like '%@traderight.test' and ${email} not like '%@resend.dev')`;
const num = (v: unknown) => (v == null ? null : Number(v));

/**
 * The PRD success metrics over requests created and members registered in [from, to). `verifiedMembers` and
 * `openReports` are as they stand now. Hidden content still counts. Exported for tests; pages use pilotMetrics.
 */
export async function pilotMetricsBetween(from: Date, to: Date) {
  const inRange = (col: typeof exchangeRequest.createdAt | typeof user.createdAt) => and(gte(col, from), lt(col, to));
  const [requests, exchanges, members, reports, invites, states] = await Promise.all([
    db.execute(sql`
      with r as (
        select ${exchangeRequest.createdAt} as created_at, (
          select min(o.created_at) from "offer" o join "user" s on s.id = o.seller_id
          where o.request_id = ${exchangeRequest.id} and ${real(sql`s.email`)}
        ) as first_offer
        from ${exchangeRequest} join ${user} on ${user.id} = ${exchangeRequest.buyerId}
        where ${real(user.email)} and ${inRange(exchangeRequest.createdAt)}
      )
      select count(*) as posted, count(first_offer) as with_offer,
        percentile_cont(0.5) within group (order by extract(epoch from first_offer - created_at) / 3600) as median_hours
      from r`),
    db.execute(sql`
      with x as (
        select o.status, o.seller_id, ${exchangeRequest.buyerId} as buyer_id from "offer" o
        join ${exchangeRequest} on ${exchangeRequest.id} = o.request_id
        join "user" b on b.id = ${exchangeRequest.buyerId} join "user" s on s.id = o.seller_id
        where o.status in ('accepted', 'completed', 'cancelled') and ${real(sql`b.email`)} and ${real(sql`s.email`)}
          and ${inRange(exchangeRequest.createdAt)}
      )
      select count(*) as accepted,
        count(*) filter (where status = 'completed') as completed,
        count(*) filter (where status = 'cancelled') as cancelled,
        (select count(*) from (
          select m from x, unnest(array[seller_id, buyer_id]) m where status = 'completed' group by m having count(*) >= 2
        ) t) as repeat_members
      from x`),
    db.execute(sql`
      with u as (
        select ${user.createdAt} as created_at, (
          select min(l.reviewed_at) from "licence_submission" l where l.user_id = ${user.id} and l.outcome = 'approved'
        ) as approved_at
        from ${user} where ${real(user.email)} and ${inRange(user.createdAt)}
      ), h as (select extract(epoch from approved_at - created_at) / 3600 as hours from u where approved_at is not null)
      select (select count(*) from u) as registrations,
        percentile_cont(0.5) within group (order by hours) as median_hours,
        percentile_cont(0.9) within group (order by hours) as p90_hours,
        count(*) filter (where hours > ${SLA_HOURS}) as over_sla
      from h`),
    db.execute(sql`
      select (select count(*) from ${user} where ${user.verificationStatus} = 'verified' and ${real(user.email)}) as verified,
        (select count(*) from "report" p join "user" u on u.id = p.reporter_id where p.status = 'open' and ${real(sql`u.email`)}) as open_reports`),
    // the pilot funnel: of the invites made in the range, how far did each person get (as it stands now)
    db.execute(sql`
      with i as (
        select u.id as uid from ${invite} left join "user" u on u.invite_code = ${invite.code}
        where ${invite.createdAt} >= ${from} and ${invite.createdAt} < ${to} and (u.id is null or ${real(sql`u.email`)})
          and (${invite.revokedAt} is null or u.id is not null) -- a withdrawn code nobody used was never really an invite
      )
      select count(*) as invited, count(uid) as registered,
        count(*) filter (where exists (select 1 from "licence_submission" l where l.user_id = uid and l.outcome = 'approved')) as verified,
        count(*) filter (where exists (select 1 from "exchange_request" r where r.buyer_id = uid)
          or exists (select 1 from "offer" o where o.seller_id = uid)) as active,
        count(*) filter (where exists (select 1 from "offer" o join "exchange_request" r on r.id = o.request_id
          where o.status = 'completed' and (o.seller_id = uid or r.buyer_id = uid))) as completed
      from i`),
    // by home state: members as they stand now, requests posted in the range
    db.execute<{ state: string; members: string; verified: string; pending: string; requests: string }>(sql`
      with m as (
        select ${user.homeRegion} as state, count(*) as members,
          count(*) filter (where ${user.verificationStatus} = 'verified') as verified,
          count(*) filter (where ${user.verificationStatus} = 'pending') as pending
        from ${user} where ${real(user.email)} group by 1
      ), r as (
        select ${exchangeRequest.region} as state, count(*) as requests from ${exchangeRequest}
        join "user" b on b.id = ${exchangeRequest.buyerId}
        where ${real(sql`b.email`)} and ${inRange(exchangeRequest.createdAt)} group by 1
      )
      select state, coalesce(members, 0) as members, coalesce(verified, 0) as verified, coalesce(pending, 0) as pending,
        coalesce(requests, 0) as requests
      from m full join r using (state) order by state`),
  ]);
  const [rq, ex, mb, rp, iv] = [requests.rows[0], exchanges.rows[0], members.rows[0], reports.rows[0], invites.rows[0]];
  const posted = Number(rq.posted), accepted = Number(ex.accepted), completed = Number(ex.completed);
  const pct = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : null);
  return {
    requestsPosted: posted,
    pctWithOffer: pct(Number(rq.with_offer), posted),
    medianHoursToFirstOffer: num(rq.median_hours),
    accepted,
    completed,
    cancelled: Number(ex.cancelled),
    pctCompleted: pct(completed, accepted),
    verifiedMembers: Number(rp.verified),
    registrations: Number(mb.registrations),
    medianHoursToVerify: num(mb.median_hours),
    p90HoursToVerify: num(mb.p90_hours),
    verifiedOver48h: Number(mb.over_sla),
    repeatMembers: Number(ex.repeat_members),
    openReports: Number(rp.open_reports),
    funnel: {
      invited: Number(iv.invited), registered: Number(iv.registered), verified: Number(iv.verified),
      active: Number(iv.active), completed: Number(iv.completed),
    },
    byState: states.rows.map((r) => ({
      state: r.state, members: Number(r.members), verified: Number(r.verified), pending: Number(r.pending), requests: Number(r.requests),
    })),
  };
}

/** The pilot's success metrics for the last 7 or 30 days, or all time. Null unless the caller is an admin. */
export async function pilotMetrics(adminId: string, range: MetricsRange) {
  const [caller] = await db.select({ role: user.role }).from(user).where(eq(user.id, adminId));
  if (caller?.role !== "admin") return null;
  const days = RANGE_DAYS[range] ?? null;
  return pilotMetricsBetween(new Date(days == null ? 0 : Date.now() - days * 86_400_000), new Date(Date.now() + 60_000));
}
