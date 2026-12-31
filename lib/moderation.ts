import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { adminAuditLog, exchangeRequest, message, offer, report, review, user } from "@/db/schema";
import { isUniqueViolation, requireActiveMember } from "@/lib/exchange";
import { reviewVisible } from "@/lib/reviews";

// Member reports into an admin queue. Report-driven only: admins hide or dismiss; suspension stays on the member page.

export const REPORT_TARGETS = ["request", "offer", "review", "member", "exchange"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

const firstName = (name: unknown) => sql<string>`split_part(${name}, ' ', 1)`;

/** The owner of a target the reporter may see, or null. */
async function targetOwner(userId: string, type: ReportTarget, targetId: string): Promise<string | null> {
  if (type === "request") {
    const [r] = await db.select({ owner: exchangeRequest.buyerId }).from(exchangeRequest)
      .where(and(eq(exchangeRequest.id, targetId), isNull(exchangeRequest.hiddenAt)));
    return r?.owner ?? null;
  }
  if (type === "member") {
    const [m] = await db.select({ id: user.id }).from(user).where(and(eq(user.id, targetId), inArray(user.verificationStatus, ["verified", "pending"])));
    return m?.id ?? null;
  }
  if (type === "review") {
    const [r] = await db.select({ owner: review.reviewerId, about: review.revieweeId, visible: sql<boolean>`${reviewVisible}` })
      .from(review).where(eq(review.id, targetId));
    return r && (r.visible || r.about === userId) ? r.owner : null;
  }
  // offer: its seller is the owner; exchange (= dispute): the other party
  const [o] = await db.select({ sellerId: offer.sellerId, buyerId: exchangeRequest.buyerId, status: offer.status })
    .from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(eq(offer.id, targetId));
  if (!o || (o.buyerId !== userId && o.sellerId !== userId)) return null;
  if (type === "offer") return o.sellerId;
  return ["accepted", "completed", "cancelled"].includes(o.status) ? (o.buyerId === userId ? o.sellerId : o.buyerId) : null;
}

/** A verified member reports something they can see. Returns an error message, or null. */
export async function reportContent(
  userId: string,
  input: { targetType: unknown; targetId: unknown; reason: unknown },
): Promise<string | null> {
  const notActive = await requireActiveMember(userId);
  if (notActive) return notActive;
  const type = input.targetType as ReportTarget;
  if (!REPORT_TARGETS.includes(type) || typeof input.targetId !== "string") return "Choose what to report.";
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length < 5 || reason.length > 500) return "Tell us what's wrong in 5 to 500 characters.";
  const targetUserId = await targetOwner(userId, type, input.targetId);
  if (!targetUserId) return "That can't be reported.";
  if (targetUserId === userId) return "You can't report your own content.";
  try {
    await db.insert(report).values({ reporterId: userId, targetType: type, targetId: input.targetId, targetUserId, reason });
  } catch (e) {
    if (isUniqueViolation(e)) return "You've already reported this.";
    throw e;
  }
  return null;
}

export async function openReportCount() {
  const [{ n }] = await db.select({ n: sql`count(*)`.mapWith(Number) }).from(report).where(eq(report.status, "open"));
  return n;
}

// columns spelled out: the subqueries must bind to the outer report row
const preview = sql<string | null>`left(case "report"."target_type"
  when 'request' then (select r.description from "exchange_request" r where r.id = "report"."target_id")
  when 'offer' then (select '$' || to_char(o.price_cents / 100.0, 'FM9999990.00') || ' · ' || o.details from "offer" o where o.id = "report"."target_id")
  when 'review' then (select v.stars || '★' || coalesce(' · ' || v.comment, '') from "review" v where v.id = "report"."target_id")
  when 'member' then (select u.name from "user" u where u.id = "report"."target_id")
  when 'exchange' then (select r.description from "offer" o join "exchange_request" r on r.id = o.request_id where o.id = "report"."target_id")
end, 140)`;

/** Open reports, oldest first. Callers are admin pages behind requireLanding("/admin"). */
export function listReports() {
  return db.select({
    id: report.id, targetType: report.targetType, targetId: report.targetId, targetUserId: report.targetUserId,
    preview, reporterFirstName: firstName(user.name), reason: report.reason, createdAt: report.createdAt,
    // timestamps are stored as UTC wall time (no tz), so compare against UTC now
    ageHours: sql<number>`floor(extract(epoch from (now() at time zone 'utc') - ${report.createdAt}) / 3600)::int`,
  }).from(report).innerJoin(user, eq(report.reporterId, user.id))
    .where(eq(report.status, "open")).orderBy(asc(report.createdAt));
}

const isAdmin = async (adminId: string) =>
  (await db.select({ role: user.role }).from(user).where(eq(user.id, adminId)))[0]?.role === "admin";

const buyerU = alias(user, "buyer");
const sellerU = alias(user, "seller");

async function targetDetail(type: string, id: string) {
  switch (type) {
    case "request": {
      const [r] = await db.select({
        id: exchangeRequest.id, description: exchangeRequest.description, category: exchangeRequest.category,
        partNumber: exchangeRequest.partNumber, photoUrl: exchangeRequest.photoUrl, suburb: exchangeRequest.suburb,
        status: exchangeRequest.status, createdAt: exchangeRequest.createdAt, hiddenAt: exchangeRequest.hiddenAt,
      }).from(exchangeRequest).where(eq(exchangeRequest.id, id));
      return r ? { kind: "request" as const, request: r } : null;
    }
    case "offer": {
      const [o] = await db.select({
        id: offer.id, priceCents: offer.priceCents, details: offer.details, pickupSuburb: offer.pickupSuburb,
        status: offer.status, createdAt: offer.createdAt, hiddenAt: offer.hiddenAt, requestDescription: exchangeRequest.description,
      }).from(offer).innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id)).where(eq(offer.id, id));
      return o ? { kind: "offer" as const, offer: o } : null;
    }
    case "review": {
      const [v] = await db.select({
        id: review.id, stars: review.stars, comment: review.comment, revieweeRole: review.revieweeRole,
        createdAt: review.createdAt, hiddenAt: review.hiddenAt, revieweeFirstName: firstName(user.name),
      }).from(review).innerJoin(user, eq(review.revieweeId, user.id)).where(eq(review.id, id));
      return v ? { kind: "review" as const, review: v } : null;
    }
    case "member": {
      const [m] = await db.select({ id: user.id, name: user.name, suburb: user.homeSuburb, status: user.verificationStatus, createdAt: user.createdAt })
        .from(user).where(eq(user.id, id));
      return m ? { kind: "member" as const, member: m } : null;
    }
    case "exchange": {
      const [x] = await db.select({
        offerId: offer.id, priceCents: offer.priceCents, details: offer.details, pickupSuburb: offer.pickupSuburb, status: offer.status,
        completedAt: offer.completedAt, cancelledAt: offer.cancelledAt, cancelReason: offer.cancelReason,
        requestId: exchangeRequest.id, description: exchangeRequest.description,
        buyerId: buyerU.id, buyerName: buyerU.name, sellerId: sellerU.id, sellerName: sellerU.name,
      }).from(offer)
        .innerJoin(exchangeRequest, eq(offer.requestId, exchangeRequest.id))
        .innerJoin(buyerU, eq(exchangeRequest.buyerId, buyerU.id))
        .innerJoin(sellerU, eq(offer.sellerId, sellerU.id))
        .where(eq(offer.id, id));
      if (!x) return null;
      const messages = await db.select({ id: message.id, senderId: message.senderId, body: message.body, createdAt: message.createdAt })
        .from(message).where(eq(message.offerId, id)).orderBy(message.createdAt);
      return { kind: "exchange" as const, exchange: x, messages };
    }
  }
  return null;
}

/**
 * A report with its target (null if the target was deleted). Null unless the caller is an admin.
 * Viewing an exchange report shows private chat, so every view writes a `view-exchange` audit row.
 */
export async function reportDetail(adminId: string, reportId: string) {
  if (!(await isAdmin(adminId))) return null;
  const [r] = await db.select({
    id: report.id, targetType: report.targetType, targetId: report.targetId, targetUserId: report.targetUserId,
    reason: report.reason, status: report.status, createdAt: report.createdAt, resolvedAt: report.resolvedAt,
    reporterId: report.reporterId, reporterFirstName: firstName(user.name),
  }).from(report).innerJoin(user, eq(report.reporterId, user.id)).where(eq(report.id, reportId));
  if (!r) return null;
  if (r.targetType === "exchange") {
    await db.insert(adminAuditLog).values({ adminId, targetUserId: r.targetUserId, action: "view-exchange", reason: `report ${r.id}` });
  }
  return { report: r, target: await targetDetail(r.targetType, r.targetId) };
}

const HIDEABLE = { request: exchangeRequest, offer, review } as const;

/**
 * Hides the reported content or dismisses the report, resolving every open report on the same target,
 * with an audit row in the same batch. Re-checks the caller is an admin. Returns an error message, or null.
 */
export async function resolveReport(adminId: string, reportId: string, action: "hide" | "dismiss", note: string): Promise<string | null> {
  if (!(await isAdmin(adminId))) return "Only admins can do that.";
  if (action !== "hide" && action !== "dismiss") return "Unknown action.";
  note = (note ?? "").trim();
  if (!note) return "Add a note.";
  const [r] = await db.select({ targetType: report.targetType, targetId: report.targetId, targetUserId: report.targetUserId, status: report.status })
    .from(report).where(eq(report.id, reportId));
  if (!r) return "Report not found.";
  if (r.status !== "open") return "This report has already been resolved.";
  const table = HIDEABLE[r.targetType as keyof typeof HIDEABLE];
  if (action === "hide" && !table) return "Suspend the member from their page instead.";

  const now = new Date();
  const resolve = db.update(report).set({ status: action === "hide" ? "actioned" : "dismissed", resolvedAt: now, resolvedBy: adminId })
    .where(and(eq(report.targetType, r.targetType), eq(report.targetId, r.targetId), eq(report.status, "open")));
  const audit = db.insert(adminAuditLog).values({
    adminId, targetUserId: r.targetUserId, action: action === "hide" ? `hide-${r.targetType}` : "dismiss-report", reason: note,
  });
  if (action === "hide") {
    await db.batch([db.update(table).set({ hiddenAt: now }).where(and(eq(table.id, r.targetId), isNull(table.hiddenAt))), resolve, audit]);
  } else {
    await db.batch([resolve, audit]);
  }
  return null;
}

export type ReportDetail = NonNullable<Awaited<ReturnType<typeof reportDetail>>>;
