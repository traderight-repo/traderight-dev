import { Skeleton } from "../../ui";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading messages">
      <Skeleton className="mb-4 h-8 w-40" />
      <div className="rounded-card bg-card p-2 shadow-card">
        <Skeleton className="m-2 h-10 rounded-full" />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3 p-2">
            <Skeleton className="size-14 flex-none rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
