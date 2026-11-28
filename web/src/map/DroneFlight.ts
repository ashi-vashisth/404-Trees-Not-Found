import { useEffect, useRef } from "react";
import { Marker, type Map } from "maplibre-gl";
import type { LineString } from "../../../shared/types";

export function useDroneFlight(map: Map | null, route: LineString | undefined, progress: number, scanning: boolean) {
  const markerRef = useRef<Marker | null>(null);
  const position = useRef(0);

  useEffect(() => {
    const start = route?.coordinates[0];
    if (!map || !start) return;

    const graphic = document.createElement("div");
    graphic.className = "drone-marker";
    graphic.setAttribute("aria-hidden", "true");
    // The footprint sits on the route. The aircraft hovers above it on screen.
    graphic.innerHTML = `
      <div class="drone-footprint"></div>
      <div class="drone-beam"></div>
      <div class="drone-aircraft">
        <i class="drone-arm"></i><i class="drone-arm"></i>
        <i class="drone-propeller"></i><i class="drone-propeller"></i>
        <i class="drone-propeller"></i><i class="drone-propeller"></i>
        <i class="drone-body"></i>
      </div>`;
    const marker = new Marker({ element: graphic }).setLngLat(start).addTo(map);
    markerRef.current = marker;
    position.current = 0;

    return () => {
      marker.remove();
      markerRef.current = null;
    };
  }, [map, route]);

  useEffect(() => {
    const marker = markerRef.current;
    const points = route?.coordinates;
    if (!marker || !points?.length) return;

    marker.getElement().classList.toggle("is-scanning", scanning);
    const last = points.length - 1;
    const target = Math.max(0, Math.min(1, progress)) * last;
    const origin = target < position.current ? 0 : position.current;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduceMotion || origin === target ? 0 : 850;
    const started = performance.now();
    let frame = 0;

    function draw(now: number) {
      if (!marker || !points) return;
      const elapsed = duration ? Math.min(1, (now - started) / duration) : 1;
      const index = origin + (target - origin) * elapsed;
      const lower = Math.floor(index);
      const [lng, lat] = points[lower];
      const [nextLng, nextLat] = points[Math.min(last, lower + 1)];
      const fraction = index - lower;
      marker.setLngLat([lng + (nextLng - lng) * fraction, lat + (nextLat - lat) * fraction]);
      position.current = index;
      if (elapsed < 1) frame = requestAnimationFrame(draw);
    }

    draw(started);
    return () => cancelAnimationFrame(frame);
  }, [map, route, progress, scanning]);
}
