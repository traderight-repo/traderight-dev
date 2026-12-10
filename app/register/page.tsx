import Link from "next/link";
import { NavyShell } from "../ui";
import { RegisterForm } from "./form";

export const metadata = { title: "Join TradeExchange" };

export default function RegisterPage() {
  return (
    <NavyShell>
      <h1 className="mb-3 text-[34px] leading-[1.1] font-extrabold tracking-[-1px]">Join TradeExchange</h1>
      <p className="mb-8 text-[15px] leading-relaxed text-navy-muted">
        After you sign up you&apos;ll upload a photo of your electrical licence. We verify accounts within 48 hours.
      </p>
      <RegisterForm />
      <p className="mt-6 text-sm text-navy-muted">
        Already a member? <Link href="/sign-in" className="font-semibold text-white underline">Sign in</Link>
      </p>
    </NavyShell>
  );
}
