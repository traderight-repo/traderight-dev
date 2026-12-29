import Link from "next/link";
import { AuthShell } from "../ui/auth-shell";
import { ForgotPasswordForm } from "./form";

export const metadata = { title: "Reset your password — TradeExchange" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <h1 className="text-xl font-bold">Reset your password</h1>
      <p className="mt-1 mb-5 text-[15px] text-muted">Enter your email and we&apos;ll send you a reset link.</p>
      <ForgotPasswordForm />
      <hr className="my-4 border-line" />
      <Link href="/sign-in" className="inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline">Back to log in</Link>
    </AuthShell>
  );
}
