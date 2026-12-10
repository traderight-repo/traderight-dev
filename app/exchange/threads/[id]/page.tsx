import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLanding } from "@/lib/access";
import { formatPrice, threadFor } from "@/lib/exchange";
import { Chat } from "./chat";

export const instant = false; // per-request session check; no useful static shell

export default async function ThreadPage({ params }: PageProps<"/exchange/threads/[id]">) {
  const user = await requireLanding("/exchange");
  const { id } = await params;
  const thread = await threadFor(user.id, id);
  if (!thread) notFound(); // no access looks the same as no thread

  const { other, request, offer } = thread;
  return (
    <div className="mx-auto max-w-[720px]">
      <Link href="/exchange/messages" className="mb-3.5 inline-block text-sm font-semibold text-muted">← All messages</Link>
      <div className="flex h-[calc(100dvh-15rem)] max-h-[640px] min-h-[420px] flex-col overflow-hidden rounded-card border border-line bg-white md:h-[calc(100dvh-14rem)]">
        <header className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <span aria-hidden className="flex size-[38px] flex-none items-center justify-center rounded-lg bg-navy text-[13px] font-extrabold text-white">
            {other.firstName.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-[15px] font-bold">
              {other.firstName}
              {other.suburb && <span className="font-normal text-muted"> · {other.suburb}</span>}
            </h1>
            <Link href={`/exchange/requests/${request.id}`} className="block truncate text-xs text-muted underline-offset-2 hover:underline">
              {request.description}
            </Link>
          </div>
          <span className="flex-none rounded-md bg-navy px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
            {formatPrice(offer.priceCents)}
          </span>
        </header>
        <Chat offerId={offer.id} userId={user.id} otherName={other.firstName} initial={thread.messages} />
      </div>
    </div>
  );
}
