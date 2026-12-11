import { db } from "@/db";
import { invite } from "@/db/schema";
import { newCode } from "@/lib/invites";
import { TERMS_VERSION } from "@/lib/terms";

/** Test-only: the sign-up fields every registration now needs, backed by a fresh one-day invite. */
export async function testInvite() {
  const code = newCode();
  await db.insert(invite).values({ code, createdBy: "test", note: "test", expiresAt: new Date(Date.now() + 86_400_000) });
  return { inviteCode: code, termsVersion: TERMS_VERSION };
}
