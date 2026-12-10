import Link from "next/link";
import { ForgotPasswordForm } from "./form";
import { NavyShell } from "../ui";

export const metadata = { title: "Reset your password — TradeExchange" };

export default function ForgotPasswordPage() {
  return (
    <NavyShell>
      <h1 className="mb-2 text-[34px] leading-[1.1] font-extrabold tracking-[-1px]">Reset your password</h1>
      <p className="mb-8 text-[15px] leading-relaxed text-navy-muted">Enter your email and we&apos;ll send you a reset link.</p>
      <ForgotPasswordForm />
      <p className="mt-6 text-sm text-navy-muted">
        <Link href="/sign-in" className="font-semibold text-white underline">Back to sign in</Link>
      </p>
    </NavyShell>
  );
}
