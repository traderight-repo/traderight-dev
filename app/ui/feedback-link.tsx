"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** "Send feedback" that remembers which page the member was on. */
export function FeedbackLink({ className }: { className?: string }) {
  const from = usePathname();
  return <Link href={`/exchange/feedback?from=${encodeURIComponent(from)}`} className={className}>Send feedback</Link>;
}
