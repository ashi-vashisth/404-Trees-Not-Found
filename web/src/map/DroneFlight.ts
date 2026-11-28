import { useEffect, useRef } from "react";
import type { Map } from "maplibre-gl";
import type { LineString } from "../../../shared/types";
import { DroneModel } from "./DroneModel";

export function useDroneFlight(map: Map | null, styleVersion: number, route: LineString | undefined, progress: number) {
  const model = useRef<DroneModel | null>(null);
  const position = useRef(0);

  useEffect(() => {
    if (!map || !styleVersion) return;
    const drone = new DroneModel();
    map.addLayer(drone);
    model.current = drone;
    return () => {
      if (map.getLayer(drone.id)) map.removeLayer(drone.id);
      model.current = null;
    };
  }, [map, styleVersion]);

  useEffect(() => {
    const drone = model.current;
    const points = route?.coordinates;
    if (!map || !drone) return;
    if (!points?.length) {
      position.current = 0;
      drone.position = null;
      map.triggerRepaint();
      return;
    }

    const last = points.length - 1;
    const target = Math.max(0, Math.min(1, progress)) * last;
    const origin = target < position.current ? 0 : position.current;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduceMotion || origin === target ? 0 : 850;
    const started = performance.now();
    let frame = 0;

    function draw(now: number) {
      if (!map || !drone || !points) return;
      const elapsed = duration ? Math.min(1, (now - started) / duration) : 1;
      const index = origin + (target - origin) * elapsed;
      const lower = Math.min(Math.floor(index), Math.max(0, last - 1));
      const [lng, lat] = points[lower];
      const [nextLng, nextLat] = points[Math.min(last, lower + 1)];
      const fraction = index - lower;
      drone.position = [lng + (nextLng - lng) * fraction, lat + (nextLat - lat) * fraction];
      drone.heading = Math.atan2((nextLng - lng) * Math.cos(lat * Math.PI / 180), nextLat - lat);
      position.current = index;
      map.triggerRepaint();
      if (elapsed < 1) frame = requestAnimationFrame(draw);
    }

    draw(started);
    return () => cancelAnimationFrame(frame);
  }, [map, styleVersion, route, progress]);
}
