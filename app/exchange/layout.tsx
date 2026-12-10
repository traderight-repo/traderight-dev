import type { ReactNode } from "react";
import { requireLanding } from "@/lib/access";
import { AppChrome } from "../ui";

export const instant = false; // per-request session check; no useful static shell

// Layouts don't re-run on client navigation: pages that need the member still call requireLanding themselves.
export default async function ExchangeLayout({ children }: { children: ReactNode }) {
  const user = await requireLanding("/exchange");
  return <AppChrome suburb={user.homeSuburb ?? undefined}>{children}</AppChrome>;
}
