import { currentUser } from "@/lib/access";
import { deletePushSubscription, parseSubscription, savePushSubscription } from "@/lib/push";

// POST saves this browser's push subscription for the signed-in member; DELETE removes it.
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const sub = parseSubscription(await req.json().catch(() => null));
  if (!sub) return new Response("Bad request", { status: 400 });
  await savePushSubscription(user.id, sub);
  return new Response(null, { status: 204 });
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return new Response("Bad request", { status: 400 });
  await deletePushSubscription(user.id, body.endpoint);
  return new Response(null, { status: 204 });
}
