import { type ComponentProps, type ReactNode, Suspense } from "react";
import Link from "next/link";
import { SignOut } from "../sign-out";
import { TabBar, TabLinks } from "./tabs";
import { FeedbackLink } from "./feedback-link";

export { Toast } from "./toast";

export function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden className="flex size-11 items-center justify-center rounded-card bg-amber text-lg font-black tracking-[-1px] text-navy">TR</div>
      <div>
        <div className="text-[17px] font-extrabold tracking-[1px]">TRADERIGHT</div>
        <div className="font-mono text-[10px] tracking-[2px] text-amber uppercase">The Toolbox In Your Pocket</div>
      </div>
    </div>
  );
}

/** Full-page navy frame for onboarding and status pages (register, sign-in, licence, suspended). */
export function NavyShell({ children }: { children: ReactNode }) {
  return (
    <div className="navy flex flex-1 flex-col bg-navy bg-stripes text-white">
      <main className="mx-auto w-full max-w-md animate-fade-in px-5 py-10">
        <BrandMark />
        <div className="mt-10">{children}</div>
      </main>
    </div>
  );
}

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-card border border-line bg-card p-5 ${className}`} {...props} />;
}

const buttonVariants = {
  primary: "bg-navy text-white hover:bg-navy-deep",
  amber: "bg-amber text-navy font-extrabold hover:brightness-95",
  ghost: "bg-transparent text-current underline-offset-4 hover:underline",
};

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: keyof typeof buttonVariants }) {
  return (
    <button
      className={`rounded-card px-4 py-3.5 font-bold disabled:opacity-50 ${buttonVariants[variant]} ${className}`}
      {...props}
    />
  );
}

/** Mono label + control + error line. The control keeps its own id/aria; give it className="field-input". */
export function Field({ id, label, error, children }: { id: string; label: ReactNode; error?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="field-label">{label}</label>
      {children}
      <p id={`${id}-error`} className="field-error" aria-live="polite">{error}</p>
    </div>
  );
}

export function VerifiedBadge() {
  return <span className="rounded-md bg-ok px-2 py-0.5 text-[11px] font-extrabold text-white">✓ VERIFIED</span>;
}

const footerLink = "font-semibold underline-offset-4 hover:underline";

/** Signed-in member app frame: navy top bar + Discover/Map/Post/Messages/Profile tabs (bottom bar on mobile). */
export function AppChrome({ suburb, children }: { suburb?: string; children: ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy text-white">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3 px-4 py-3 md:px-5">
          <Link href="/exchange" className="flex flex-none items-center gap-2.5">
            <span aria-hidden className="flex size-[34px] items-center justify-center rounded-lg bg-amber text-sm font-black tracking-[-0.5px] text-navy">TR</span>
            <span className="leading-none">
              <span className="block text-[15px] font-extrabold tracking-[1px]">TRADERIGHT</span>
              <span className="mt-0.5 block font-mono text-[8px] tracking-[1.5px] whitespace-nowrap text-amber uppercase">TradeExchange · Beta</span>
            </span>
          </Link>
          <div className="flex min-w-0 items-center gap-3">
            {suburb && (
              <Link href="/exchange/profile#homeSuburb" aria-label={`Home suburb ${suburb}, change`}
                className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-full border border-[#2a3a60] bg-navy-deep px-3 text-[13px] hover:border-amber">
                <span aria-hidden className="text-amber">◎</span> <span className="truncate">{suburb}</span>
              </Link>
            )}
            <SignOut />
          </div>
        </div>
        {/* usePathname suspends on routes with unknown dynamic params (e.g. /exchange/requests/[id]) */}
        <Suspense fallback={<TabLinks />}>
          <TabBar />
        </Suspense>
      </header>
      <main className="mx-auto w-full max-w-[1180px] flex-1 animate-fade-in px-5 pt-6 pb-24 md:pb-10">
        {children}
        <footer className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-4 text-sm text-muted">
          {/* usePathname suspends on routes with unknown dynamic params, as with the tab bar */}
          <Suspense fallback={<Link href="/exchange/feedback" className={footerLink}>Send feedback</Link>}>
            <FeedbackLink className={footerLink} />
          </Suspense>
          <Link href="/terms" className={footerLink}>Terms</Link>
          <Link href="/privacy" className={footerLink}>Privacy</Link>
        </footer>
      </main>
    </>
  );
}
