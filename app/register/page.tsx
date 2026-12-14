import Link from "next/link";
import { checkInvite, normaliseCode } from "@/lib/invites";
import { NavyShell } from "../ui";
import { RegisterForm } from "./form";

export const metadata = { title: "Join TradeExchange" };
export const instant = false; // reads the invite code from the URL and checks it per request

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const code = normaliseCode((await searchParams).code);
  const inviteError = code ? await checkInvite(code) : null;

  return (
    <NavyShell>
      <h1 className="mb-3 text-[34px] leading-[1.1] font-extrabold tracking-[-1px]">Join TradeExchange</h1>
      <p className="mb-8 text-[15px] leading-relaxed text-navy-muted">
        After you sign up you&apos;ll upload a photo of your electrical licence. We verify accounts within 48 hours.
      </p>
      {inviteError && <p className="field-error mb-6" role="alert">{inviteError}</p>}
      <RegisterForm inviteCode={inviteError ? "" : code} />
      <p className="mt-6 text-sm text-navy-muted">
        Already a member? <Link href="/sign-in" className="font-semibold text-white underline">Sign in</Link>
      </p>
    </NavyShell>
  );
}
