import { eq } from "drizzle-orm";
import { db } from "@/db";
import { exchangeRequest } from "@/db/schema";
import { notFound, photoViewer, streamPhoto } from "../../serve";

// A request's photo for verified members; a hidden request's only for its buyer and admins (as getRequestForViewer).
export async function GET(_req: Request, ctx: RouteContext<"/api/photos/requests/[id]">) {
  const viewer = await photoViewer();
  if (!viewer) return notFound();
  const { id } = await ctx.params;
  const [r] = await db.select({ photoUrl: exchangeRequest.photoUrl, buyerId: exchangeRequest.buyerId, hiddenAt: exchangeRequest.hiddenAt })
    .from(exchangeRequest).where(eq(exchangeRequest.id, id));
  if (!r || (r.hiddenAt && r.buyerId !== viewer.id && viewer.role !== "admin")) return notFound();
  return streamPhoto(r.photoUrl);
}
