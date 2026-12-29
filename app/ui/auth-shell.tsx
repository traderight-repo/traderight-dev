import type { ReactNode } from "react";
import { BadgeCheck, Handshake, MapPin } from "lucide-react";
import { Card } from ".";

/** Button look for links (Button itself is a <button>); 44px tall on touch screens. */
export const linkButton = {
  amber: "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] bg-amber px-4 py-2 font-semibold text-navy hover:brightness-95",
  primary: "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] bg-navy px-4 py-2 font-semibold text-white hover:bg-navy-deep",
  secondary: "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] bg-secondary px-4 py-2 font-semibold text-navy hover:brightness-95",
};

const props = [
  { icon: BadgeCheck, title: "Licensed electricians only", body: "Every member's licence is checked by our team." },
  { icon: MapPin, title: "Sparkies near you", body: "Post what you need and see requests around your suburb." },
  { icon: Handshake, title: "Deal directly", body: "Chat, agree a price and swap parts with no middleman." },
];

/**
 * Signed-out and status pages, Facebook-login style: brand and pitch on the canvas, the form in a white card.
 * Stacked on mobile with the brand on top; the pitch shows there only with `pitchOnMobile`.
 */
export function AuthShell({ children, pitchOnMobile = false }: { children: ReactNode; pitchOnMobile?: boolean }) {
  return (
    <main className="flex flex-1 items-center bg-paper">
      <div className="mx-auto grid w-full max-w-[980px] animate-fade-in gap-8 px-5 py-10 md:grid-cols-[1fr_400px] md:items-center md:gap-14 md:py-16">
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex size-12 items-center justify-center rounded-card bg-amber text-xl font-black tracking-[-1px] text-navy">TR</span>
            <span className="text-2xl font-extrabold tracking-[1px] text-navy">TRADERIGHT</span>
          </div>
          <div className={pitchOnMobile ? "" : "hidden md:block"}>
            <p className="text-2xl leading-snug font-semibold md:text-[28px]">
              Post what you need. Get offers from licensed sparkies nearby.
            </p>
            <ul className="mt-6 flex flex-col gap-4">
              {props.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-3">
                  <span aria-hidden className="flex size-10 flex-none items-center justify-center rounded-full bg-card shadow-card">
                    <Icon className="size-5 text-navy" />
                  </span>
                  <span>
                    <span className="block font-semibold">{title}</span>
                    <span className="text-[15px] text-muted">{body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <Card className="p-6">{children}</Card>
      </div>
    </main>
  );
}
