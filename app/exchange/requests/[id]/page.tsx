import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { requireLanding } from "@/lib/access";
import { CATEGORY, isCategory } from "@/lib/categories";
import { formatPrice, getRequestForViewer } from "@/lib/exchange";
import { Avatar, Card, StatusChip, Toast, MemberBadge } from "../../../ui";
import { ago, PostCard } from "../../feed";
import { Report } from "../../../ui/report";
import { AcceptButton } from "./accept-button";
import { closeRequestAction, reopenRequestAction } from "./actions";
import { ConfirmButton } from "./confirm-button";
import { OfferForm } from "./offer-form";

export const metadata = { title: "Request · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

type Offer = NonNullable<Awaited<ReturnType<typeof getRequestForViewer>>>["offers"][number];

const STATUS_TEXT: Record<string, string> = {
  pending: "Waiting for the buyer", accepted: "Accepted", closed: "Closed — the buyer chose another offer",
  completed: "Completed", cancelled: "Didn't go ahead",
};
// every offer has a chat; these are the ones still taking messages (pending: talk it over before accepting)
const chatOpen = (status: string) => status === "pending" || status === "accepted";
const memberLink = "-my-3 inline-block py-3 underline-offset-2 hover:underline md:my-0 md:py-0"; // 44px tap height on phones, no layout shift
const messageLink = "inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] bg-secondary px-3 text-sm font-semibold text-navy hover:brightness-95 md:min-h-9";

export default async function RequestPage({ params, searchParams }: PageProps<"/exchange/requests/[id]">) {
  const user = await requireLanding("/exchange");
  const { id } = await params;
  const { toast } = await searchParams;
  const data = await getRequestForViewer(user.id, id);
  if (!data) notFound();
  const { request: req, isBuyer, offers, hidden, canReopen } = data;
  const open = req.status === "open";
  const mine = isBuyer ? undefined : offers[0]; // non-buyers only ever see their own offer

  return (
    <div className="mx-auto flex max-w-[680px] flex-col gap-4">
      <Link href="/exchange" className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted hover:text-navy">← Back to Discover</Link>
      <h1 className="sr-only">{isCategory(req.category) ? CATEGORY[req.category].label : "Request"} wanted{req.quantity > 1 && ` (Qty ${req.quantity})`}</h1>

      <PostCard
        post={req}
        name={isBuyer ? "You" : <Link href={`/exchange/members/${req.buyerId}`} className={memberLink}>{req.buyerFirstName}</Link>}
        // only cancelExchange leaves a request cancelled without closedAt ("Didn't go ahead"); otherwise the buyer closed it
        aside={<StatusChip status={req.status === "cancelled" && req.closedAt ? "closed" : req.status} />}
      >
        <div className="mx-4 flex flex-col gap-3 border-t border-line py-2 empty:hidden">
          {isBuyer && open && (
            <ConfirmButton action={closeRequestAction.bind(null, req.id)} label="Close request"
              prompt="Close this request? Pending offers will be closed and it can't be reopened." />
          )}
          {canReopen && (
            <div className="py-1">
              <p className="mb-2.5 text-sm">The exchange didn&apos;t go ahead. Reopen the request to take offers again; earlier offers come back.</p>
              <ConfirmButton action={reopenRequestAction.bind(null, req.id)} label="Reopen request" />
            </div>
          )}
          {!isBuyer && <div className="text-right"><Report type="request" id={req.id} what="this request" /></div>}
        </div>
      </PostCard>

      {hidden && (
        <p role="note" className="rounded-card bg-amber-tint px-4 py-3.5 text-sm">
          An admin hid this request after a report. Other members can no longer see it.
        </p>
      )}

      {isBuyer ? (
        <Card role="region" aria-labelledby="offers-title">
          <h2 id="offers-title" className="mb-3 text-lg font-bold">Offers ({offers.length})</h2>
          {offers.length === 0 ? (
            <p className="text-[15px] text-muted">No offers yet. Members near {req.suburb} can see your request.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {offers.map((o) => (
                <OfferComment
                  key={o.id} offer={o}
                  name={<Link href={`/exchange/members/${o.sellerId}`} className={memberLink}>{o.sellerFirstName}</Link>}
                  meta={o.status !== "pending" && <StatusChip kind="offer" status={o.status} />}
                >
                  {open && o.status === "pending" && (
                    <AcceptButton requestId={req.id} offerId={o.id} label={`${formatPrice(o.priceCents)} from ${o.sellerFirstName}`} />
                  )}
                  <Link href={`/exchange/threads/${o.id}`} className={messageLink}>
                    <MessageCircle aria-hidden className="size-4" />
                    {chatOpen(o.status) ? `Message ${o.sellerFirstName}` : "Open chat"}
                  </Link>
                  <div className="ml-auto"><Report type="offer" id={o.id} what={`${o.sellerFirstName}'s offer`} /></div>
                </OfferComment>
              ))}
            </ul>
          )}
        </Card>
      ) : mine ? (
        <Card role="region" aria-label="Your offer">
          <ul>
            <OfferComment
              offer={mine} name="You"
              meta={<span>Your offer · {mine.status === "closed" && req.closedAt ? "Closed — the buyer closed this request" : STATUS_TEXT[mine.status]}</span>}
            >
              <Link href={`/exchange/threads/${mine.id}`} className={messageLink}>
                <MessageCircle aria-hidden className="size-4" />
                {chatOpen(mine.status) ? `Message ${req.buyerFirstName}` : "Open chat"}
              </Link>
            </OfferComment>
          </ul>
        </Card>
      ) : open ? (
        <OfferForm requestId={req.id} homeSuburb={user.homeSuburb ?? undefined} />
      ) : (
        <Card className="text-[15px] text-muted">
          {req.status === "cancelled" ? "This request is closed." : "This request has already been filled."}
        </Card>
      )}
      <p className="text-center text-xs text-muted">Payment is between you and the other member</p>
      <Toast message={typeof toast === "string" ? toast : undefined} />
    </div>
  );
}

/** An offer styled as a comment: avatar, grey bubble (name, price, details, pickup), then a meta/actions line. */
function OfferComment({ offer: o, name, meta, children }: { offer: Offer; name: ReactNode; meta?: ReactNode; children?: ReactNode }) {
  const accepted = o.status === "accepted" || o.status === "completed";
  return (
    <li className={`flex gap-2 ${o.status === "closed" ? "opacity-60" : ""}`}>
      <Avatar name={o.sellerFirstName} src={o.sellerImage} size={36} />
      <div className="min-w-0 flex-1">
        <div className={`inline-block max-w-full rounded-2xl px-3.5 py-2 ${accepted ? "bg-ok-tint" : "bg-paper"}`}>
          <p className="flex items-center gap-1 text-sm font-semibold">{name} <MemberBadge status={o.sellerStatus} /></p>
          <p className="font-mono text-lg font-bold">{formatPrice(o.priceCents)}</p>
          <p className="text-[15px] whitespace-pre-line">{o.details}</p>
          <p className="mt-0.5 text-[13px] text-muted">Pickup in {o.pickupSuburb}{o.sellerSuburb && ` · ${o.sellerFirstName} is from ${o.sellerSuburb}`}</p>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-2 text-xs text-muted">
          <span>{ago(o.createdAt)}</span>
          {meta}
        </div>
        {children && <div className="mt-1.5 flex flex-wrap items-start gap-2 px-1">{children}</div>}
      </div>
    </li>
  );
}
