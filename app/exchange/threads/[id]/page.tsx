import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLanding } from "@/lib/access";
import { canSendInThread, formatPrice, threadFor } from "@/lib/exchange";
import { reviewStateFor } from "@/lib/reviews";
import { LocalTime } from "../../../ui/local-time";
import { Report } from "../../../ui/report";
import { Stars } from "../../member-stats";
import { Chat } from "./chat";
import { Completion } from "./completion";
import { ReviewForm } from "./review-form";

export const instant = false; // per-request session check; no useful static shell

const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };

export default async function ThreadPage({ params }: PageProps<"/exchange/threads/[id]">) {
  const user = await requireLanding("/exchange");
  const { id } = await params;
  const thread = await threadFor(user.id, id);
  if (!thread) notFound(); // no access looks the same as no thread
  const [canSend, reviews] = await Promise.all([canSendInThread(user.id, id), reviewStateFor(user.id, id)]);

  const { other, request, offer, status, isBuyer } = thread;
  const name = other.firstName;
  const mineConfirmed = isBuyer ? thread.buyerConfirmedAt : thread.sellerConfirmedAt;
  const theirsConfirmed = isBuyer ? thread.sellerConfirmedAt : thread.buyerConfirmedAt;

  return (
    <div className="mx-auto max-w-[720px]">
      <Link href="/exchange/messages" className="mb-3.5 inline-block text-sm font-semibold text-muted">← All messages</Link>

      <section aria-label="Exchange status" className="mb-3.5 flex flex-col gap-3 rounded-card border border-line bg-white px-4 py-3.5">
        {status === "accepted" && (
          <>
            <p className="text-sm">
              {mineConfirmed ? `You confirmed. Waiting for ${name} to confirm.`
                : theirsConfirmed ? `${name} confirmed. Waiting for you.`
                : `Once the handover is done, both of you confirm it here.`}
            </p>
            <Completion offerId={offer.id} confirmed={!!mineConfirmed} />
          </>
        )}
        {status === "completed" && (
          <p className="text-sm font-bold text-ok">✓ Completed {thread.completedAt && <LocalTime date={thread.completedAt} options={DAY} />}</p>
        )}
        {status === "cancelled" && (
          <p className="text-sm">
            <span className="font-bold">Didn&apos;t go ahead</span> — {thread.cancelledByMe ? "you" : name}
            {thread.cancelledAt && <>, <LocalTime date={thread.cancelledAt} options={DAY} /></>}
            {thread.cancelReason && <>: <q>{thread.cancelReason}</q></>}
          </p>
        )}
        {status === "completed" && reviews && <ReviewCard state={reviews} offerId={offer.id} name={name} />}
      </section>

      <div className="flex h-[calc(100dvh-15rem)] max-h-[640px] min-h-[420px] flex-col overflow-hidden rounded-card border border-line bg-white md:h-[calc(100dvh-14rem)]">
        <header className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <span aria-hidden className="flex size-[38px] flex-none items-center justify-center rounded-lg bg-navy text-[13px] font-extrabold text-white">
            {name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-[15px] font-bold">
              <Link href={`/exchange/members/${other.id}`} className="underline-offset-2 hover:underline">{name}</Link>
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
        <Chat offerId={offer.id} userId={user.id} otherName={name} initial={thread.messages}
          readOnly={canSend ? undefined : "This exchange didn't go ahead. The chat is read-only."} />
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
    <div className="border-t border-line pt-3">
      <h2 className="mb-2 font-mono text-xs tracking-[1.5px] text-muted uppercase">Reviews</h2>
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
