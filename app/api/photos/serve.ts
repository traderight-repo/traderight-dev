import { get } from "@vercel/blob";
import { currentUser, landingFor } from "@/lib/access";

/** Signed-in verified members and admins may see photos; null for anyone else. */
export async function photoViewer() {
  const user = await currentUser();
  return user && ["/exchange", "/admin"].includes(landingFor(user)) ? user : null;
}

export const notFound = () => new Response("Not found", { status: 404 });

/** Streams a private blob; the blob URL and token never reach the browser. */
export async function streamPhoto(url: string | null | undefined) {
  const blob = url ? await get(url, { access: "private" }) : null;
  if (blob?.statusCode !== 200) return notFound();
  return new Response(blob.stream, { headers: { "Content-Type": blob.blob.contentType, "Cache-Control": "private, max-age=300" } });
}
