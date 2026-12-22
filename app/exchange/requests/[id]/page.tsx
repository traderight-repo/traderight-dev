import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLanding } from "@/lib/access";
import { formatPrice, getRequestForViewer } from "@/lib/exchange";
import { Toast, VerifiedBadge } from "../../../ui";
import { ago } from "../../feed";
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
const IN_THREAD = ["accepted", "completed", "cancelled"]; // offers with a chat
const BADGE: Record<string, string> = { open: "Open", accepted: "Offer accepted", completed: "Completed", cancelled: "Closed" };

export default async function RequestPage({ params, searchParams }: PageProps<"/exchange/requests/[id]">) {
  const user = await requireLanding("/exchange");
  const { id } = await params;
  const { toast } = await searchParams;
  const data = await getRequestForViewer(user.id, id);
  if (!data) notFound();
  const { request: req, isBuyer, offers, hidden, canReopen } = data;
  const open = req.status === "open";
  const mine = isBuyer ? undefined : offers[0]; // non-buyers only ever see their own offer

  const specs: [string, string][] = [
    ["Category", req.category],
    ...(req.partNumber ? [["Part number", req.partNumber] as [string, string]] : []),
    ["Suburb", req.suburb],
    ["Posted", ago(req.createdAt)],
  ];

  return (
    <>
      <Link href="/exchange" className="mb-4 inline-flex text-sm font-semibold text-muted hover:text-navy">← Back to Discover</Link>
      <div className="grid items-start gap-7 md:grid-cols-2">
        <div className={`relative flex ${req.photoUrl ? "h-[260px]" : "h-36"} items-center justify-center overflow-hidden rounded-2xl border border-line bg-[repeating-linear-gradient(135deg,#e6e2d6_0_12px,#efece3_12px_24px)] md:h-[340px]`}>
          {req.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- public blob URL, no next/image remote config needed
            <img src={req.photoUrl} alt={`Photo for this ${req.category} request`} className="size-full object-cover" />
          ) : (
            <span className="rounded-lg bg-white/75 px-3 py-1.5 font-mono text-xs tracking-[1.5px] text-muted uppercase">No photo</span>
          )}
          <span className={`absolute top-3.5 left-3.5 rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold tracking-[0.5px] uppercase ${open ? "bg-navy text-white" : req.status === "cancelled" ? "bg-line text-navy" : "bg-ok text-white"}`}>
            {req.status === "cancelled" && !req.closedAt ? "Didn't go ahead" : BADGE[req.status]}
          </span>
        </div>

        <div className="flex flex-col gap-4">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.5px] first-letter:uppercase">{req.category} wanted</h1>
          <div className="overflow-hidden rounded-[14px] border border-line bg-white">
            <div className="bg-navy px-4 py-2.5 font-mono text-[11px] tracking-[1.5px] text-white uppercase">Request</div>
            <dl>
              {specs.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-[#f0eee6] px-4 py-3 text-sm">
                  <dt className="text-muted">{k}</dt>
                  <dd className={`text-right font-mono font-semibold ${k === "Category" ? "capitalize" : ""}`}>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="px-4 py-3.5 text-sm leading-relaxed whitespace-pre-line">{req.description}</p>
          </div>

          <div className="flex items-center gap-3.5 rounded-[14px] border border-line bg-white px-4 py-3.5">
            <div aria-hidden className="flex size-12 items-center justify-center rounded-card bg-navy text-base font-extrabold text-white">
              {req.buyerFirstName.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2 font-bold">
                {isBuyer ? "You" : <Link href={`/exchange/members/${req.buyerId}`} className="underline-offset-2 hover:underline">{req.buyerFirstName}</Link>}
                <VerifiedBadge />
              </div>
              <div className="mt-0.5 text-[13px] text-muted">Buyer · {req.suburb}</div>
            </div>
          </div>

          {hidden && (
            <p role="note" className="rounded-[14px] border-2 border-amber bg-white px-4 py-3.5 text-sm">
              An admin hid this request after a report. Other members can no longer see it.
            </p>
          )}
          {isBuyer && open && (
            <ConfirmButton action={closeRequestAction.bind(null, req.id)} label="Close request"
              prompt="Close this request? Pending offers will be closed and it can't be reopened." />
          )}
          {canReopen && (
            <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
              <p className="mb-2.5 text-sm">The exchange didn&apos;t go ahead. Reopen the request to take offers again; earlier offers come back.</p>
              <ConfirmButton action={reopenRequestAction.bind(null, req.id)} label="Reopen request" />
            </div>
          )}
          {!isBuyer && (mine ? (
            <div className={`rounded-[14px] border-2 bg-white px-4 py-3.5 ${mine.status === "accepted" ? "border-ok" : "border-line"}`}>
              <p className="font-bold">Your offer: <span className="font-mono">{formatPrice(mine.priceCents)}</span> · {mine.status === "closed" && req.closedAt ? "Closed — the buyer closed this request" : STATUS_TEXT[mine.status]}</p>
              {IN_THREAD.includes(mine.status) && (
                <Link href={`/exchange/threads/${mine.id}`} className="mt-3 inline-flex rounded-card bg-navy px-4 py-2.5 font-bold text-white hover:bg-navy-deep">
                  {mine.status === "accepted" ? `Message ${req.buyerFirstName}` : "Open chat"}
                </Link>
              )}
            </div>
          ) : open ? (
            <OfferForm requestId={req.id} summary={req.description} homeSuburb={user.homeSuburb ?? undefined} />
          ) : (
            <p className="rounded-[14px] border border-line bg-white px-4 py-3.5 text-sm text-muted">
              {req.status === "cancelled" ? "This request is closed." : "This request has already been filled."}
            </p>
          ))}
          {!isBuyer && <div className="text-right"><Report type="request" id={req.id} what="this request" /></div>}
          <p className="text-center font-mono text-xs text-muted">Payment is between you and the other member</p>
        </div>
      </div>

      {isBuyer && (
        <section aria-labelledby="offers-title" className="mt-9">
          <h2 id="offers-title" className="mb-3 text-xl font-extrabold">Offers ({offers.length})</h2>
          {offers.length === 0 ? (
            <p className="rounded-[14px] border border-dashed border-[#d6d0c1] bg-white px-5 py-10 text-center text-muted">
              No offers yet. Members near {req.suburb} can see your request.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {offers.map((o) => <OfferCard key={o.id} offer={o} requestId={req.id} open={open} />)}
            </ul>
          )}
        </section>
      )}
      <Toast message={typeof toast === "string" ? toast : undefined} />
    </>
  );
}

function OfferCard({ offer: o, requestId, open }: { offer: Offer; requestId: string; open: boolean }) {
  const accepted = o.status === "accepted" || o.status === "completed";
  return (
    <li className={`rounded-[14px] border-2 bg-white p-4 ${accepted ? "border-ok" : "border-line"} ${o.status === "closed" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-mono text-2xl font-semibold">{formatPrice(o.priceCents)}</span>
        {o.status !== "pending" && (
          <span className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${accepted ? "bg-ok text-white" : "bg-line text-navy"}`}>{o.status === "cancelled" ? "Didn't go ahead" : o.status}</span>
        )}
      </div>
      <p className="mt-1.5 text-sm whitespace-pre-line">{o.details}</p>
      <p className="mt-2 text-[13px] text-muted">
        Pickup in {o.pickupSuburb} · <Link href={`/exchange/members/${o.sellerId}`} className="font-semibold text-navy underline-offset-2 hover:underline">{o.sellerFirstName}</Link>
        {o.sellerSuburb && <> from {o.sellerSuburb}</>} · {ago(o.createdAt)}
      </p>
      {open && o.status === "pending" && (
        <div className="mt-3"><AcceptButton requestId={requestId} offerId={o.id} label={`${formatPrice(o.priceCents)} from ${o.sellerFirstName}`} /></div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 empty:hidden">
        {IN_THREAD.includes(o.status) && (
          <Link href={`/exchange/threads/${o.id}`} className="inline-flex rounded-card bg-navy px-4 py-2.5 font-bold text-white hover:bg-navy-deep">
            {o.status === "accepted" ? `Message ${o.sellerFirstName}` : "Open chat"}
          </Link>
        )}
        <div className="ml-auto"><Report type="offer" id={o.id} what={`${o.sellerFirstName}'s offer`} /></div>
      </div>
    </li>
  );
}
