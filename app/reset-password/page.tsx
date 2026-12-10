import { Suspense } from "react";
import { ResetPasswordForm } from "./form";
import { NavyShell } from "../ui";

export const metadata = { title: "Choose a new password — TradeExchange" };

export default function ResetPasswordPage() {
  return (
    <NavyShell>
      <h1 className="mb-8 text-[34px] leading-[1.1] font-extrabold tracking-[-1px]">Choose a new password</h1>
      {/* the token comes from the URL, which isn't known at prerender */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </NavyShell>
  );
}
