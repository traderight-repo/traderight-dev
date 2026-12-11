import Link from "next/link";
import { checkInvite, normaliseCode } from "@/lib/invites";
import { Button, NavyShell } from "../ui";
import { RegisterForm, WaitlistForm } from "./form";

export const metadata = { title: "Join TradeExchange" };
export const instant = false; // reads the invite code from the URL and checks it per request

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const code = normaliseCode((await searchParams).code);
  const inviteError = code ? await checkInvite(code) : null;

  if (code && !inviteError) {
    return (
      <NavyShell>
        <h1 className="mb-3 text-[34px] leading-[1.1] font-extrabold tracking-[-1px]">Join TradeExchange</h1>
        <p className="mb-8 text-[15px] leading-relaxed text-navy-muted">
          After you sign up you&apos;ll upload a photo of your electrical licence. We verify accounts within 48 hours.
        </p>
        <RegisterForm inviteCode={code} />
        <p className="mt-6 text-sm text-navy-muted">
          Already a member? <Link href="/sign-in" className="font-semibold text-white underline">Sign in</Link>
        </p>
      </NavyShell>
    );
  }

  return (
    <NavyShell>
      <h1 className="mb-3 text-[34px] leading-[1.1] font-extrabold tracking-[-1px]">Join TradeExchange</h1>
      <p className="mb-6 text-[15px] leading-relaxed text-navy-muted">
        We&apos;re piloting TradeExchange with invited electricians in Perth. Have an invite code? Enter it below. Otherwise,
        join the waitlist and we&apos;ll invite you as we open up.
      </p>
      <form className="mb-2 flex gap-2">
        <label htmlFor="code" className="sr-only">Invite code</label>
        <input
          id="code" name="code" defaultValue={code} placeholder="Invite code" autoComplete="off" autoCapitalize="characters"
          aria-invalid={!!inviteError} aria-describedby="code-error" className="field-input flex-1 font-mono uppercase"
        />
        <Button variant="amber">Continue</Button>
      </form>
      <p id="code-error" className="field-error mb-8" role="alert">{inviteError}</p>
      <h2 className="mb-4 text-xl font-extrabold">Join the waitlist</h2>
      <WaitlistForm />
      <p className="mt-6 text-sm text-navy-muted">
        Already a member? <Link href="/sign-in" className="font-semibold text-white underline">Sign in</Link>
      </p>
    </NavyShell>
  );
}
