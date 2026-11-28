import { useEffect, useRef, useState } from "react";
import { LngLat, Map, type ExpressionSpecification, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import SunCalc from "suncalc";
import type { Position, Spot } from "../../../shared/types";
import { sizeColors, sizeNames } from "../map/demo";
import { facades, surfaceTile } from "../flight/buildingSurfaces";
import { DroneFleetLayer } from "./DroneFleet";
import { addLabels, GLYPHS } from "./labels";
import { footprints, formation, mappedSwath, pathLength, pointAlong } from "./flight";
import type { treeLayers } from "./trees";

setWorkerUrl(workerUrl);

const empty = { type: "FeatureCollection" as const, features: [] };

// Real Bangkok: Esri satellite imagery under OpenStreetMap building footprints (OpenFreeMap).
const style: StyleSpecification = {
  version: 8,
  glyphs: GLYPHS,
  sources: {
    imagery: { type: "raster", tileSize: 256, maxzoom: 19,
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics" },
    osm: { type: "vector", url: "https://tiles.openfreemap.org/planet",
      attribution: "© OpenStreetMap contributors · OpenFreeMap" },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#1d2a2c" } },
    { id: "imagery", type: "raster", source: "imagery", paint: { "raster-saturation": -0.15, "raster-contrast": 0.05 } },
  ],
};

type Layers = ReturnType<typeof treeLayers>;

export function SiteMap({ route, flightPath, spots, layers, selected, date, scanning, progress, onSelect, roadChecks, onMapReady }: {
  route: Position[]; flightPath: Position[]; spots: Spot[]; layers: Layers; selected: string | null; date: Date;
  onMapReady?: (ready: boolean) => void;
  roadChecks?: GeoJSON.FeatureCollection<GeoJSON.Point>;
  scanning: boolean; progress: number; onSelect: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map | null>(null);
  const [ready, setReady] = useState(0);
  const [failed, setFailed] = useState(false);
  const markers = useRef(new globalThis.Map<string, Marker>());
  const select = useRef(onSelect);
  select.current = onSelect;
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const initialCenter = useRef<Position>(route[0] ?? [100.6012, 13.7058]);

  useEffect(() => {
    if (!host.current) return;
    let m: Map;
    try {
      m = new Map({ container: host.current, style, center: initialCenter.current, zoom: 17.2, pitch: 58, bearing: -38, maxPitch: 80, attributionControl: { compact: true } });
    } catch { setFailed(true); onMapReady?.(true); return; }
    m.addControl(new NavigationControl({ visualizePitch: true }), "top-right");
    m.on("load", () => {
      const geo = (id: string) => m.addSource(id, { type: "geojson", data: empty });
      ["route", "shadows", "crowns", "trunks", "swath", "footprints", "road-checks"].forEach(geo);
      m.addLayer({ id: "swath", type: "fill", source: "swath", paint: { "fill-color": "#ffffff", "fill-opacity": 0.1 } });
      m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round" },
        paint: { "line-color": "#ffffff", "line-width": 1.5, "line-opacity": 0.55, "line-dasharray": [3, 3] } });
      m.addLayer({ id: "footprints", type: "line", source: "footprints", paint: { "line-color": "#ffffff", "line-width": 1, "line-opacity": 0.7 } });
      m.addLayer({ id: "shadows", type: "fill", source: "shadows", paint: { "fill-color": "#0b1418", "fill-opacity": 0.42 } });
      const h: ExpressionSpecification = ["coalesce", ["get", "render_height"], 9];
      const base: ExpressionSpecification = ["coalesce", ["get", "render_min_height"], 0];
      const pick: ExpressionSpecification = ["case", [">=", h, 35], 3,
        ["%", ["abs", ["to-number", ["id"], ["round", h]]], 3]];
      for (const index of facades.keys()) {
        for (const finish of ["facade","roof"]) {
          const tile = surfaceTile(index, finish === "roof");
          m.addImage(`${finish}-${index}`, tile.getContext("2d")!.getImageData(0, 0, tile.width, tile.height), {pixelRatio:3});
        }
      }
      m.addLayer({ id: "buildings", type: "fill-extrusion", source: "osm", "source-layer": "building", minzoom: 14,
        paint: {
          "fill-extrusion-pattern": ["match", pick, 0, "facade-0", 1, "facade-1", 2, "facade-2", "facade-3"],
          "fill-extrusion-height": h,
          "fill-extrusion-base": base,
          "fill-extrusion-opacity": 1,
          "fill-extrusion-vertical-gradient": true,
        } });
      m.addLayer({ id: "roofs", type: "fill-extrusion", source: "osm", "source-layer": "building", minzoom: 14,
        paint: {
          "fill-extrusion-pattern": ["match", pick, 0, "roof-0", 1, "roof-1", 2, "roof-2", "roof-3"],
          "fill-extrusion-base": ["-", h, 0.4],
          "fill-extrusion-height": ["+", h, 0.05],
        } });
      m.addLayer({ id: "trunks", type: "fill-extrusion", source: "trunks",
        paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-height": ["get", "height"], "fill-extrusion-base": ["get", "base"] } });
      m.addLayer({ id: "crowns", type: "fill-extrusion", source: "crowns",
        paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": ["get", "base"], "fill-extrusion-vertical-gradient": true } });
      m.addLayer({ id: "road-checks", type: "circle", source: "road-checks", paint: {
        "circle-radius": 5, "circle-color": ["match", ["get", "verdict"], "candidate", "#35dc76", "blocked", "#ff695c", "#ffb521"],
        "circle-stroke-width": 1, "circle-stroke-color": "#fff",
      } });
      addLabels(m);
      m.on("click", "crowns", (e) => { const id = e.features?.[0]?.properties?.spotId; if (id) select.current(String(id)); });
      m.on("mouseenter", "crowns", () => { m.getCanvas().style.cursor = "pointer"; });
      m.on("mouseleave", "crowns", () => { m.getCanvas().style.cursor = ""; });
      setReady((v) => v + 1); onMapReady?.(true);
    });
    m.on("error", (e) => { console.warn("map:", e.error?.message); if (String(e.error?.message ?? "").includes("WebGL")) setFailed(true); });
    setMap(m);
    if (import.meta.env.DEV) (window as unknown as { romMap: Map }).romMap = m;
    const live = markers.current;
    return () => { live.forEach((x) => x.remove()); live.clear(); m.remove(); setMap(null); };
  }, [onMapReady]);

  // Route line and camera framing.
  useEffect(() => {
    if (!map || !ready) return;
    map.getSource<GeoJSONSource>("route")?.setData(route.length > 1 ?
      { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: route } } : empty);
    if (route.length > 1 && !scanning) {
      // Fit the street's length across the canvas width (fitBounds with pitch zooms far out).
      const mid = route[Math.floor(route.length / 2)] as [number, number];
      const ends = new LngLat(route[0][0], route[0][1]).distanceTo(new LngLat(route[route.length - 1][0], route[route.length - 1][1]));
      const mpp = Math.max(ends, 120) / (map.getCanvas().clientWidth * 0.95);
      const zoom = Math.log2((156543.03 * Math.cos((mid[1] * Math.PI) / 180)) / mpp);
      map.easeTo({ center: mid, zoom: Math.min(18.4, zoom), pitch: 56, bearing: bearingOf(route), duration: 1400 });
    }
  }, [map, ready, route, scanning]);

  useEffect(() => {
    if (ready) map?.getSource<GeoJSONSource>("road-checks")?.setData(roadChecks ?? empty);
  }, [map, ready, roadChecks]);

  // Trees, trunks, shadows.
  useEffect(() => {
    if (!map || !ready) return;
    map.getSource<GeoJSONSource>("crowns")?.setData(layers.crowns);
    map.getSource<GeoJSONSource>("trunks")?.setData(layers.trunks);
    map.getSource<GeoJSONSource>("shadows")?.setData(layers.shadows);
  }, [map, ready, layers]);

  // Light the 3D scene from the real sun position.
  useEffect(() => {
    if (!map || !ready) return;
    const c = map.getCenter();
    const sun = SunCalc.getPosition(date, c.lat, c.lng);
    const azimuth = ((sun.azimuth * 180) / Math.PI + 180 + 360) % 360;
    const altitude = Math.max(2, (sun.altitude * 180) / Math.PI);
    map.setLight({ anchor: "map", position: [1.4, azimuth, 90 - altitude], intensity: sun.altitude > 0 ? 0.42 : 0.12,
      color: altitude < 15 ? "#ffd2a0" : "#fff7ea" });
  }, [map, ready, date]);

  // Pins for every assessed location.
  useEffect(() => {
    if (!map) return;
    const ids = new Set(spots.map((s) => s.id));
    markers.current.forEach((marker, id) => { if (!ids.has(id)) { marker.remove(); markers.current.delete(id); } });
    for (const spot of spots) {
      let marker = markers.current.get(spot.id);
      if (!marker) {
        const anchor = document.createElement("div");
        const el = document.createElement("button");
        el.type = "button";
        el.className = "site-pin";
        el.onclick = (e) => { e.stopPropagation(); select.current(spot.id); };
        anchor.append(el);
        marker = new Marker({ element: anchor, anchor: "bottom" }).setLngLat([spot.lng, spot.lat]).addTo(map);
        markers.current.set(spot.id, marker);
      }
      const el = marker.getElement().firstElementChild as HTMLElement;
      el.style.setProperty("--pin", sizeColors[spot.size]);
      el.title = `${sizeNames[spot.size]} · priority ${spot.priority}`;
      el.setAttribute("aria-label", `${sizeNames[spot.size]} tree spot, priority ${spot.priority}`);
      el.setAttribute("aria-pressed", String(selected === spot.id));
      marker.getElement().style.zIndex = selected === spot.id ? "3" : "";
    }
  }, [map, spots, selected]);

  useEffect(() => {
    const spot = spots.find((s) => s.id === selected);
    if (map && spot && !scanning) map.easeTo({ center: [spot.lng, spot.lat], zoom: Math.max(map.getZoom(), 18.6), duration: 800 });
  }, [map, selected, spots, scanning]);

  // Four drones fly the street in formation; the camera follows the lead.
  useEffect(() => {
    if (!map || !ready || !scanning || flightPath.length < 2) return;
    const fleet = new DroneFleetLayer();
    map.addLayer(fleet, "trunks");
    const total = pathLength(flightPath);
    let lead = progressRef.current * total, frame = 0, swathAt = -100;
    const started = performance.now();
    const tick = (now: number) => {
      const t = (now - started) / 1000;
      const target = progressRef.current * total;
      lead += (target - lead) * 0.025;
      const craft = formation(flightPath, lead, t);
      fleet.craft = craft;
      map.getSource<GeoJSONSource>("footprints")?.setData({ type: "FeatureCollection",
        features: footprints(craft).map((geometry) => ({ type: "Feature", properties: {}, geometry })) });
      if (lead - swathAt > 4) {
        swathAt = lead;
        const swath = mappedSwath(flightPath, lead);
        map.getSource<GeoJSONSource>("swath")?.setData(swath ?? empty);
      }
      const eye = pointAlong(flightPath, lead + 28);
      map.jumpTo({ center: eye.position as [number, number], zoom: 19.2, pitch: 55, bearing: (eye.heading * 180) / Math.PI });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      if (map.getLayer(fleet.id)) map.removeLayer(fleet.id);
      map.getSource<GeoJSONSource>("footprints")?.setData(empty);
    };
  }, [map, ready, scanning, flightPath]);

  return <>
    <div className="site-map" ref={host} aria-label="3D map of the scanned street" />
    {failed && <p className="site-map-error" role="status">The 3D map needs WebGL. The analysis still works.</p>}
  </>;
}

function bearingOf(route: Position[]) {
  const [a, b] = [route[0], route[route.length - 1]];
  const deg = (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI;
  // Look across the street at an angle rather than straight down it.
  return deg - 60;
}
