import { currentUser } from "@/lib/access";
import { canAccessThread } from "@/lib/exchange";
import { authorizeChannel, realtimeEnabled, threadIdFromChannel } from "@/lib/realtime";

// The only access control for live chat events: the channel name is parsed, never trusted.
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!realtimeEnabled) return new Response("Realtime is not configured", { status: 503 });
  const form = await req.formData().catch(() => null);
  const socketId = form?.get("socket_id");
  const channel = form?.get("channel_name");
  if (typeof socketId !== "string" || typeof channel !== "string") return new Response("Bad request", { status: 400 });
  const offerId = threadIdFromChannel(channel);
  if (!offerId || !(await canAccessThread(user.id, offerId))) return new Response("Forbidden", { status: 403 });
  return Response.json(authorizeChannel(socketId, channel));
}
