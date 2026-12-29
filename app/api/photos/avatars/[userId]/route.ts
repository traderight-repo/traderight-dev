import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { notFound, photoViewer, streamPhoto } from "../../serve";

// A member's profile photo, for verified members and admins only.
export async function GET(_req: Request, ctx: RouteContext<"/api/photos/avatars/[userId]">) {
  if (!(await photoViewer())) return notFound();
  const { userId } = await ctx.params;
  const [u] = await db.select({ image: user.image }).from(user).where(eq(user.id, userId));
  return streamPhoto(u?.image);
}
