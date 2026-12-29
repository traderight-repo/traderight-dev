import { Card, Skeleton } from "../ui";

// Also the fallback for every /exchange route without its own loading.tsx (profile, map, requests), so keep it page-neutral.
export default function ExchangeLoading() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto flex max-w-[680px] flex-col gap-4">
      <Skeleton className="h-7 w-48" />
      {[0, 1].map((i) => (
        <Card key={i} className="flex flex-col gap-3">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="h-24 w-full" />
        </Card>
      ))}
    </div>
  );
}
