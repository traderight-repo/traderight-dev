import { MessageCircle } from "lucide-react";
import { requireLanding } from "@/lib/access";
import { formatPrice, listThreads } from "@/lib/exchange";
import { EmptyState } from "../../ui";
import { ThreadList } from "./thread-list";

export const metadata = { title: "Messages · TradeExchange" };
export const instant = false; // per-request session check; no useful static shell

export default async function MessagesPage() {
  const user = await requireLanding("/exchange");
  const threads = await listThreads(user.id);

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Messages</h1>
      {threads.length === 0 ? (
        <EmptyState icon={<MessageCircle className="size-10" />} title="No conversations yet"
          body="Every offer gets a chat, so buyer and seller can talk it over before accepting." />
      ) : (
        <ThreadList threads={threads.map((t) => ({ ...t, price: formatPrice(t.priceCents) }))} />
      )}
    </>
  );
}
