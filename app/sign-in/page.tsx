import Link from "next/link";
import { SignInForm } from "./form";
import { NavyShell } from "../ui";

export const metadata = { title: "Sign in — TradeExchange" };

export default function SignInPage() {
  return (
    <NavyShell>
      <h1 className="mb-8 text-[34px] leading-[1.1] font-extrabold tracking-[-1px]">Sign in</h1>
      <SignInForm />
      <p className="mt-6 text-sm text-navy-muted">
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center font-semibold text-white underline">Forgot password?</Link>
      </p>
      <p className="mt-2 text-sm text-navy-muted">
        New to TradeExchange? <Link href="/register" className="font-semibold text-white underline">Create an account</Link>
      </p>
    </NavyShell>
  );
}
