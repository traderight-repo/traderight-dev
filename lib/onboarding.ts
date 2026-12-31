import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";

export type OnboardingFacts = {
  licence: boolean; suburb: boolean; photo: boolean; push: boolean; traded: boolean; dismissed: boolean;
};

export type OnboardingStep = { key: string; emoji: string; label: string; href?: string; done: boolean; optional?: boolean };

/** The "Get started" steps, ticked from real data. Null once every required step is done or the member hid the card. */
export function onboardingSteps(f: OnboardingFacts) {
  const steps: OnboardingStep[] = [
    { key: "licence", emoji: "📸", label: "Upload your licence — takes 30 sec", href: "/licence", done: f.licence },
    { key: "suburb", emoji: "📍", label: "Set your suburb so we show stuff near you", href: "/exchange/profile#homeSuburb", done: f.suburb },
    { key: "photo", emoji: "🙂", label: "Add a photo so people know who they're dealing with", href: "/exchange/profile", done: f.photo, optional: true },
    // optional: iPhone members can't turn it on until they add the app to their Home Screen
    { key: "push", emoji: "🔔", label: "Turn on notifications so you don't miss an offer", done: f.push, optional: true },
    { key: "trade", emoji: "🛠️", label: "Post what you need, or make an offer", href: "/exchange/requests/new", done: f.traded },
  ];
  const required = steps.filter((s) => !s.optional);
  if (f.dismissed || required.every((s) => s.done)) return null;
  return { steps, done: steps.filter((s) => s.done).length, total: steps.length };
}

// "user"."id" spelled out: drizzle drops table names in single-table selects, which would bind to the subquery's own id
// licence: verified, or a photo waiting for review (an expired member's old approved one doesn't count)
export async function onboardingFor(userId: string) {
  const [f] = await db.select({
    licence: sql<boolean>`${user.verificationStatus} = 'verified' or exists (select 1 from "licence_submission" l where l.user_id = "user"."id" and l.outcome is null)`,
    suburb: sql<boolean>`${user.homeSuburb} is not null`,
    photo: sql<boolean>`${user.image} is not null`,
    push: sql<boolean>`exists (select 1 from "push_subscription" p where p.user_id = "user"."id")`,
    traded: sql<boolean>`exists (select 1 from "exchange_request" r where r.buyer_id = "user"."id")
      or exists (select 1 from "offer" o where o.seller_id = "user"."id")`,
    dismissed: sql<boolean>`${user.onboardingDismissedAt} is not null`,
  }).from(user).where(eq(user.id, userId));
  return f ? onboardingSteps(f) : null;
}

export async function dismissOnboarding(userId: string) {
  await db.update(user).set({ onboardingDismissedAt: new Date() }).where(eq(user.id, userId));
}
