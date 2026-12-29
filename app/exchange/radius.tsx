"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Radius slider shared by Discover and Map; writes `r` to the URL (keeping `c`) once the thumb settles. */
export function RadiusControl({ path, r, c }: { path: string; r: number; c?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(r);

  useEffect(() => {
    if (value === r) return;
    const t = setTimeout(() => {
      const q = new URLSearchParams({ r: String(value), ...(c && { c }) });
      router.replace(`${path}?${q}`, { scroll: false });
    }, 300);
    return () => clearTimeout(t);
  }, [value, r, c, path, router]);

  return (
    <label className="flex flex-none items-center gap-2 rounded-full bg-card px-3.5 shadow-card">
      <span className="text-sm font-semibold text-muted">Radius</span>
      <input
        type="range" min={1} max={50} value={value} onChange={(e) => setValue(Number(e.target.value))}
        aria-valuetext={`${value} km`} className="h-11 w-24 accent-navy md:h-9 md:w-32"
      />
      <span className="min-w-[48px] text-right text-sm font-semibold">{value} km</span>
    </label>
  );
}
