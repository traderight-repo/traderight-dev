import Link from "next/link";
import { checkInvite, normaliseCode } from "@/lib/invites";
import { AuthShell } from "../ui/auth-shell";
import { RegisterForm } from "./form";

export const metadata = { title: "Join TradeExchange" };
export const instant = false; // reads the invite code from the URL and checks it per request

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const code = normaliseCode((await searchParams).code);
  const inviteError = code ? await checkInvite(code) : null;

  return (
    <AuthShell>
      <h1 className="text-xl font-bold">Create a new account</h1>
      <p className="mt-1 mb-5 text-[15px] text-muted">
        After you sign up you&apos;ll upload a photo of your electrical licence. We verify accounts within 48 hours.
      </p>
      {inviteError && <p className="field-error mb-5" role="alert">{inviteError}</p>}
      <RegisterForm inviteCode={inviteError ? "" : code} />
      <hr className="my-4 border-line" />
      <p className="text-center text-sm">
        Already have an account? <Link href="/sign-in" className="inline-flex min-h-11 items-center font-semibold underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}
