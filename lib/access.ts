import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

// verificationStatus is typed optional by better-auth; a missing value falls through to "not verified"
type Member = { role?: string | null; verificationStatus?: string | null };

/** The one page each kind of user is allowed to be on. */
export function landingFor(user: Member | null): string {
  if (!user) return "/sign-in";
  if (user.role === "admin") return "/admin";
  if (user.verificationStatus === "verified") return "/exchange";
  if (user.verificationStatus === "suspended") return "/suspended";
  return "/licence"; // pending, or declined and allowed to resubmit
}

export async function currentUser() {
  return (await auth.api.getSession({ headers: await headers() }))?.user ?? null;
}

/** Server-side gate for a page: anyone who doesn't belong on `path` is sent to their own landing page. */
export async function requireLanding(path: string) {
  const user = await currentUser();
  const dest = landingFor(user);
  if (!user || dest !== path) redirect(dest);
  return user;
}
