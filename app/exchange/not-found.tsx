import Link from "next/link";
import { Card } from "../ui";

export const metadata = { title: "Not found · TradeExchange" };

/** Missing request or thread ids, or ones the member can't see: shown inside the app frame. */
export default function ExchangeNotFound() {
  return (
    <Card className="mx-auto max-w-md bg-white text-center">
      <h1 className="text-xl font-extrabold">Not found</h1>
      <p className="mt-1 text-sm text-muted">This request or conversation doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <Link href="/exchange" className="mt-4 inline-flex min-h-11 items-center rounded-card bg-navy px-4 font-bold text-white hover:bg-navy-deep">
        Back to Discover
      </Link>
    </Card>
  );
}
