import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { requireLanding } from "@/lib/access";
import { canSendInThread, formatPrice, markThreadRead, threadFor } from "@/lib/exchange";
import { reviewStateFor } from "@/lib/reviews";
import { Avatar, VerifiedBadge } from "../../../ui";
import { LocalTime } from "../../../ui/local-time";
import { Report } from "../../../ui/report";
import { Stars } from "../../member-stats";
import { AcceptButton } from "../../requests/[id]/accept-button";
import { Chat } from "./chat";
import { Completion } from "./completion";
import { ReviewForm } from "./review-form";

export const metadata = { title: "Conversation · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };

export default async function ThreadPage({ params }: PageProps<"/exchange/threads/[id]">) {
  const user = await requireLanding("/exchange");
  const { id } = await params;
  const thread = await threadFor(user.id, id);
  if (!thread) notFound(); // no access looks the same as no thread
  const [canSend, reviews] = await Promise.all([canSendInThread(user.id, id), reviewStateFor(user.id, id), markThreadRead(user.id, id)]);

  const { other, request, offer, status, isBuyer } = thread;
  const name = other.firstName;
  const mineConfirmed = isBuyer ? thread.buyerConfirmedAt : thread.sellerConfirmedAt;
  const theirsConfirmed = isBuyer ? thread.sellerConfirmedAt : thread.buyerConfirmedAt;

  return (
    <div className="mx-auto max-w-[720px]">
      <div className="flex flex-col overflow-hidden rounded-card bg-card shadow-card">
        <header className="flex items-center gap-2.5 border-b border-line p-3">
          <Link href="/exchange/messages" aria-label="All messages"
            className="-ml-1 flex size-11 flex-none items-center justify-center rounded-full text-navy hover:bg-surface-hover md:hidden">
            <ArrowLeft aria-hidden className="size-5" />
          </Link>
          <Avatar name={name} src={other.image} size={40} />
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-1 text-[15px] font-semibold">
              <Link href={`/exchange/members/${other.id}`} className="inline-flex min-h-6 flex-none items-center underline-offset-2 hover:underline">{name}</Link>
              {other.verified && <VerifiedBadge />}
              {other.suburb && <span className="min-w-0 truncate font-normal text-muted">· {other.suburb}</span>}
            </h1>
            <Link href={`/exchange/requests/${request.id}`} className="block truncate text-xs leading-6 text-muted underline-offset-2 hover:underline">
              {request.description}
            </Link>
          </div>
          <span className="flex-none rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-navy">
            {formatPrice(offer.priceCents)}
          </span>
        </header>

        {/* pinned under the header so the latest messages and the composer stay above the fold on phones */}
        <section aria-label="Exchange status" className="border-b border-line bg-paper px-3 py-2 text-sm">
          {status === "pending" && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="min-w-0 flex-1 basis-48">
                <span className="font-semibold">Offer of {formatPrice(offer.priceCents)}</span>
                {canSend ? (isBuyer ? " — ask anything before you accept." : ` — waiting for ${name} to accept.`) : " — this request is no longer taking offers."}
              </p>
              {isBuyer && canSend && (
                <AcceptButton requestId={request.id} offerId={offer.id} toThread label={`${formatPrice(offer.priceCents)} from ${name}`} />
              )}
            </div>
          )}
          {status === "closed" && (
            <p>{request.closedByBuyer ? "This request was closed." : "This request went to another offer."}</p>
          )}
          {status === "accepted" && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="min-w-0 flex-1 basis-48">
                {mineConfirmed ? `You confirmed. Waiting for ${name} to confirm.`
                  : theirsConfirmed ? `${name} confirmed. Waiting for you.`
                  : `Once the handover is done, both of you confirm it here.`}
              </p>
              <Completion offerId={offer.id} confirmed={!!mineConfirmed} />
            </div>
          )}
          {status === "completed" && (
            <details className="group">
              <summary className="flex min-h-9 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                <span className="flex-1 font-semibold text-ok-strong">✓ Completed {thread.completedAt && <LocalTime date={thread.completedAt} options={DAY} />}</span>
                {reviews && (
                  <span className="inline-flex items-center gap-1 font-semibold text-navy">
                    {reviews.canReview ? "Leave a review" : "Reviews"}
                    <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
                  </span>
                )}
              </summary>
              {reviews && <ReviewCard state={reviews} offerId={offer.id} name={name} />}
            </details>
          )}
          {status === "cancelled" && (
            <p>
              <span className="font-semibold">Didn&apos;t go ahead</span> — {thread.cancelledByMe ? "you" : name}
              {thread.cancelledAt && <>, <LocalTime date={thread.cancelledAt} options={DAY} /></>}
              {thread.cancelReason && <>: <q>{thread.cancelReason}</q></>}
            </p>
          )}
        </section>

        <Chat offerId={offer.id} userId={user.id} otherName={name} otherImage={other.image} initial={thread.messages}
          seenByOther={thread.seenByOther} readOnly={canSend ? undefined : status === "cancelled" ? "This exchange didn't go ahead. The chat is read-only." : "The chat is read-only."} />
      </div>
      <div className="mt-2 text-right"><Report type="exchange" id={offer.id} what="this exchange" label="Report a problem" /></div>
    </div>
  );
}

type ReviewState = NonNullable<Awaited<ReturnType<typeof reviewStateFor>>>;

function ReviewCard({ state, offerId, name }: { state: ReviewState; offerId: string; name: string }) {
  const { mine, theirs, canReview, revealsAt } = state;
  const until = revealsAt ? <LocalTime date={revealsAt} options={DAY} /> : "";
  return (
    <div className="mt-2 border-t border-line pt-3 pb-1">
      <h2 className="sr-only">Reviews</h2>
      {canReview && <ReviewForm offerId={offerId} otherName={name} />}
      {canReview && <p className="mt-2 text-xs text-muted">Reviews are blind: {name} sees yours once they&apos;ve reviewed you, or on {until}.</p>}
      {mine && <ReviewLine who="Your review" stars={mine.stars} comment={mine.comment} />}
      {theirs ? <ReviewLine who={`${name}'s review of you`} stars={theirs.stars} comment={theirs.comment} />
        : mine ? <p className="mt-2 text-sm text-muted">Hidden until {name} reviews or {until}.</p>
        : !canReview && <p className="text-sm text-muted">Reviews closed {until}.</p>}
    </div>
  );
}

function ReviewLine({ who, stars, comment }: { who: string; stars: number; comment: string | null }) {
  return (
    <div className="mt-2 text-sm">
      <p><span className="font-semibold">{who}:</span> <Stars n={stars} /></p>
      {comment && <p className="mt-0.5 whitespace-pre-line text-muted">{comment}</p>}
    </div>
  );
}
