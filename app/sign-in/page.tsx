import Link from "next/link";
import { AuthShell, linkButton } from "../ui/auth-shell";
import { SignInForm } from "./form";

export const metadata = { title: "Log in — TradeExchange" };

export default function SignInPage() {
  return (
    <AuthShell>
      <h1 className="mb-5 text-center text-xl font-bold">Log in to TradeExchange</h1>
      <SignInForm />
      <p className="mt-3 text-center text-sm">
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">Forgotten password?</Link>
      </p>
      <hr className="my-4 border-line" />
      <div className="flex justify-center">
        <Link href="/register" className={linkButton.amber}>Create new account</Link>
      </div>
    </AuthShell>
  );
}
