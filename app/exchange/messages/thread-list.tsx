"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import type { listThreads } from "@/lib/exchange";
import { Avatar, StatusChip, VerifiedBadge } from "../../ui";
import { RelativeTime } from "../../ui/local-time";

type Thread = Awaited<ReturnType<typeof listThreads>>[number] & { price: string };

/** Messenger-style inbox; the search filters the already-loaded threads by name or request text. */
export function ThreadList({ threads }: { threads: Thread[] }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? threads.filter((t) => t.otherFirstName.toLowerCase().includes(needle) || t.description.toLowerCase().includes(needle))
    : threads;

  return (
    <div className="rounded-card bg-card p-2 shadow-card">
      <div className="relative m-2">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <label htmlFor="thread-search" className="sr-only">Search messages</label>
        <input id="thread-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Messages"
          className="h-11 w-full rounded-full bg-secondary pr-4 pl-9 text-base focus:outline-2 focus:outline-navy" />
      </div>
      {shown.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">No conversations match “{q.trim()}”.</p>}
      <ul>
        {shown.map((t) => (
          <li key={t.offerId}>
            <Link href={`/exchange/threads/${t.offerId}`} className="flex items-center gap-3 rounded-card p-2 hover:bg-surface-hover">
              <Avatar name={t.otherFirstName} src={t.otherImage} size={56} />
              <span className="min-w-0 flex-1">
                <span className={`flex items-center gap-1 text-[15px] ${t.unread ? "font-bold" : "font-medium"}`}>
                  <span className="truncate">{t.otherFirstName}</span>{t.otherVerified && <VerifiedBadge />}
                </span>
                <span className={`flex gap-1 text-[13px] ${t.unread ? "font-bold text-navy" : "text-muted"}`}>
                  <span className="truncate">
                    {t.lastMessage ?? (t.status === "accepted" ? "Offer accepted. Agree the pickup point." : t.status === "pending" ? "Offer pending. Ask a question before accepting." : "No messages.")}
                  </span>
                  <span className="flex-none">· <RelativeTime date={t.lastMessageAt ?? t.decidedAt} /></span>
                </span>
                <span className="block truncate text-xs text-muted">{t.price} · {t.description}</span>
              </span>
              <span className="flex flex-none flex-col items-end gap-1.5">
                <StatusChip status={t.status} kind="thread" />
                {t.unread && <span className="size-3 rounded-full bg-navy"><span className="sr-only">Unread</span></span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
