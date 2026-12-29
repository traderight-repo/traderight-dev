import { Card, Skeleton } from "../../ui";

export default function Loading() {
  return (
    <div className="mx-auto max-w-[680px]" aria-busy="true" aria-label="Loading notifications">
      <Card className="flex flex-col gap-3 p-4">
        <Skeleton className="h-7 w-40" />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
