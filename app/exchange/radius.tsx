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
    <label className="flex items-center gap-3 rounded-card border border-line bg-white px-4 py-2.5">
      <span className="font-mono text-[11px] tracking-[1px] text-muted uppercase">Radius</span>
      <input
        type="range" min={1} max={50} value={value} onChange={(e) => setValue(Number(e.target.value))}
        aria-valuetext={`${value} km`} className="w-32 accent-navy"
      />
      <span className="min-w-[52px] text-right font-mono text-[13px] font-semibold">{value} km</span>
    </label>
  );
}
