import { CATEGORY, isCategory } from "@/lib/categories";

/** A request category as a small pill: icon + label in the category's accent. Nothing for an unknown value. */
export function CategoryBadge({ category, className = "" }: { category: string | null | undefined; className?: string }) {
  if (!isCategory(category)) return null;
  const { label, Icon, accent } = CATEGORY[category];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${accent} ${className}`}>
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  );
}
