/** Red unread pill pinned to the corner of a `relative` parent. Hidden at zero; shows "9+" past nine. */
export function CountBadge({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -top-1 -right-1.5 min-w-5 rounded-full bg-danger px-1 text-center text-[11px] leading-5 font-bold text-white ring-2 ring-card">
      <span aria-hidden>{count > 9 ? "9+" : count}</span>
      <span className="sr-only">, {count} {label}</span>
    </span>
  );
}
