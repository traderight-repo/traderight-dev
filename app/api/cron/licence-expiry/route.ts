import { timingSafeEqual } from "node:crypto";
import { runLicenceExpiry } from "@/lib/licence-expiry";

// Vercel cron calls this daily with `Authorization: Bearer $CRON_SECRET`. Without the secret set, nobody can run it.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await runLicenceExpiry());
}
