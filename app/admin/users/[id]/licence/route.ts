import { and, desc, eq, isNotNull } from "drizzle-orm";
import { get } from "@vercel/blob";
import { db } from "@/db";
import { licenceSubmission } from "@/db/schema";
import { currentUser } from "@/lib/access";

// Streams a member's latest licence photo from the private store to admins only; the blob URL and token never reach the browser.
export async function GET(_req: Request, ctx: RouteContext<"/admin/users/[id]/licence">) {
  if ((await currentUser())?.role !== "admin") return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const [sub] = await db.select({ key: licenceSubmission.storageKey }).from(licenceSubmission)
    .where(and(eq(licenceSubmission.userId, id), isNotNull(licenceSubmission.storageKey)))
    .orderBy(desc(licenceSubmission.submittedAt)).limit(1);
  const blob = sub?.key ? await get(sub.key, { access: "private" }) : null;
  if (blob?.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(blob.stream, {
    headers: { "Content-Type": blob.blob.contentType, "Cache-Control": "private, no-store" },
  });
}
