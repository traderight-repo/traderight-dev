import { Skeleton } from "../../../ui";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading conversation" className="mx-auto max-w-[720px] overflow-hidden rounded-card bg-card shadow-card">
      <div className="flex items-center gap-3 border-b border-line p-3">
        <Skeleton className="size-10 flex-none rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <div className="flex h-[min(55dvh,520px)] flex-col justify-end gap-2 p-4">
        <Skeleton className="h-9 w-1/2 rounded-[18px]" />
        <Skeleton className="h-9 w-2/5 self-end rounded-[18px]" />
        <Skeleton className="h-9 w-3/5 rounded-[18px]" />
      </div>
      <div className="border-t border-line p-3"><Skeleton className="h-10 rounded-full" /></div>
    </div>
  );
}
