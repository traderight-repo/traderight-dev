"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import L from "leaflet";
import Link from "next/link";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { CategoryBadge } from "../../ui/category-badge";
import type { MapProps } from "./map-view";

// divIcons avoid Leaflet's default marker images, which bundlers don't resolve
const youIcon = L.divIcon({
  className: "",
  iconSize: [0, 0],
  html: '<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-9px)"><div style="width:18px;height:18px;border-radius:50%;background:var(--color-amber);border:3px solid var(--color-card);box-shadow:0 2px 6px rgb(0 0 0/.3)"></div><div style="font:600 10px var(--font-mono),monospace;background:var(--color-navy);color:var(--color-card);padding:2px 6px;border-radius:5px;margin-top:4px">YOU</div></div>',
});
const pinIcon = (count: number) => L.divIcon({
  className: "",
  iconSize: [0, 0],
  html: `<div style="transform:translate(-50%,-100%);display:inline-block;background:var(--color-navy);color:var(--color-card);border:2px solid var(--color-card);border-radius:9999px;padding:4px 10px;font:600 12px var(--font-mono),monospace;box-shadow:0 3px 8px rgb(0 0 0/.25);white-space:nowrap">${count}</div>`,
});

function FitRadius({ lat, lng, radiusKm }: { lat: number; lng: number; radiusKm: number }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(L.latLng(lat, lng).toBounds(radiusKm * 2000), { padding: [12, 12] });
  }, [map, lat, lng, radiusKm]);
  return null;
}

export default function LeafletMap({ home, radiusKm, pins }: MapProps) {
  const center: [number, number] = [home.lat, home.lng];
  // on phones one finger scrolls the page (pinch still pans/zooms the map), so the map can't trap scrolling
  return (
    <MapContainer center={center} zoom={11} scrollWheelZoom={false} dragging={!L.Browser.mobile} className="size-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitRadius lat={home.lat} lng={home.lng} radiusKm={radiusKm} />
      <Circle center={center} radius={radiusKm * 1000} pathOptions={{ className: "stroke-navy fill-navy", weight: 2, dashArray: "6 6", fillOpacity: 0.07 }} />
      <Marker position={center} icon={youIcon} title={`You · ${home.suburb}`} />
      {pins.map((p) => (
        <Marker key={p.suburb} position={[p.lat, p.lng]} icon={pinIcon(p.requests.length)} title={`${p.suburb}: ${p.requests.length} request${p.requests.length === 1 ? "" : "s"}`}>
          <Popup>
            <strong>{p.suburb}</strong> · {p.distanceKm.toFixed(1)} km
            <ul style={{ margin: "6px 0 0", padding: 0, listStyle: "none" }}>
              {p.requests.map((q) => (
                <li key={q.id} style={{ marginTop: 4 }}><CategoryBadge category={q.category} /> <Link href={`/exchange/requests/${q.id}`}>{q.description}</Link></li>
              ))}
            </ul>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
