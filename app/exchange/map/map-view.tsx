"use client";

import dynamic from "next/dynamic";

export type Pin = {
  suburb: string; lat: number; lng: number; distanceKm: number;
  requests: { id: string; category: string; description: string }[];
};
export type MapProps = { home: { suburb: string; lat: number; lng: number }; radiusKm: number; pins: Pin[] };

// Leaflet touches window on import, so it only loads in the browser
const LeafletMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center bg-[#dfe6ea] text-sm text-muted">Loading map…</div>,
});

export function MapView(props: MapProps) {
  return <LeafletMap {...props} />;
}
