"use client";

import { useEffect, useRef } from "react";
import type { Mosque } from "@/lib/types";
import "leaflet/dist/leaflet.css";

export function MosqueMap({ mosques, selectedId, onSelect, className = "h-[420px]" }: { mosques: Mosque[]; selectedId?: string; onSelect?: (id: string) => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markersRef = useRef<import("leaflet").LayerGroup | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((L) => {
      if (cancelled || !ref.current || mapRef.current) return;
      const map = L.map(ref.current, { scrollWheelZoom: false, attributionControl: true }).setView([28.84, 78.78], 13);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
      markersRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      renderMarkers(L);
    });
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null; markersRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    import("leaflet").then(renderMarkers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mosques, selectedId]);

  function renderMarkers(L: typeof import("leaflet")) {
    const map = mapRef.current;
    const group = markersRef.current;
    if (!map || !group) return;
    group.clearLayers();
    const points: [number, number][] = [];
    mosques.filter((m) => m.latitude != null && m.longitude != null).forEach((mosque) => {
      const point: [number, number] = [mosque.latitude!, mosque.longitude!];
      points.push(point);
      const selected = mosque.id === selectedId;
      const marker = L.marker(point, {
        icon: L.divIcon({ className: "mcm-marker", html: `<div class="mcm-marker-inner" style="${selected ? "background:#D7BB7A;color:#0C2923;transform:rotate(-45deg) scale(1.15)" : ""}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 21V10a8 8 0 0 1 16 0v11M2 21h20M9 21v-5a3 3 0 0 1 6 0v5"/></svg></div>`, iconSize: [38, 38], iconAnchor: [19, 38] }),
        title: mosque.name,
      });
      marker.bindPopup(`<strong>${mosque.name}</strong><br><span>${mosque.locality}, ${mosque.city}</span><br><a href="/mosques/${mosque.id}">View timings</a>`);
      marker.on("click", () => onSelect?.(mosque.id));
      marker.addTo(group);
    });
    if (points.length) map.fitBounds(L.latLngBounds(points).pad(0.18), { maxZoom: 14 });
  }

  return <div className={`relative z-0 overflow-hidden rounded-[26px] border shadow-soft ${className}`}><div ref={ref} className="h-full w-full" role="application" aria-label="Interactive mosque map" /></div>;
}
