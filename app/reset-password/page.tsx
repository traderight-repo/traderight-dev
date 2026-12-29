import { Suspense } from "react";
import { AuthShell } from "../ui/auth-shell";
import { ResetPasswordForm } from "./form";

export const metadata = { title: "Choose a new password — TradeExchange" };

export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <h1 className="mb-5 text-xl font-bold">Choose a new password</h1>
      {/* the token comes from the URL, which isn't known at prerender */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
