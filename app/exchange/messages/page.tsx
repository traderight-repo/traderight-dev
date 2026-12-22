import Link from "next/link";
import { requireLanding } from "@/lib/access";
import { formatPrice, listThreads } from "@/lib/exchange";
import { Card } from "../../ui";
import { LocalTime } from "../../ui/local-time";

export const metadata = { title: "Messages · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

const CHIP: Record<string, [string, string]> = {
  accepted: ["In progress", "bg-[#fdeecb] text-[#8a6300]"],
  completed: ["Completed", "bg-[#d7f0e0] text-[#1f6b3e]"],
  cancelled: ["Didn't go ahead", "bg-line text-muted"],
};

export default async function MessagesPage() {
  const user = await requireLanding("/exchange");
  const threads = await listThreads(user.id);

  return (
    <>
      <h1 className="mb-5 text-[26px] font-extrabold tracking-[-0.5px]">Messages</h1>
      {threads.length === 0 ? (
        <Card className="bg-white text-center">
          <p className="font-bold">No conversations yet</p>
          <p className="mt-1 text-sm text-muted">A chat opens here when a buyer accepts an offer.</p>
        </Card>
      ) : (
        <ul className="overflow-hidden rounded-card border border-line bg-white">
          {threads.map((t) => (
            <li key={t.offerId} className="border-b border-line last:border-b-0">
              <Link href={`/exchange/threads/${t.offerId}`} className="flex items-center gap-3.5 p-4 hover:bg-card">
                <span aria-hidden className="flex size-[46px] flex-none items-center justify-center rounded-card bg-navy font-extrabold text-white">
                  {t.otherFirstName.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2">
                    <span className="truncate text-[15px] font-bold">{t.otherFirstName}</span>
                    <span className="flex-none text-xs text-muted"><LocalTime date={t.lastMessageAt ?? t.acceptedAt ?? new Date()} options={{ dateStyle: "medium", timeStyle: "short" }} /></span>
                  </span>
                  <span className="my-0.5 block truncate font-mono text-xs text-navy">
                    {formatPrice(t.priceCents)} · {t.description}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13.5px] text-muted">
                      {t.lastMessage ?? (t.status === "accepted" ? "Offer accepted. Agree the pickup point." : "No messages.")}
                    </span>
                    {CHIP[t.status] && (
                      <span className={`flex-none rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${CHIP[t.status][1]}`}>{CHIP[t.status][0]}</span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
