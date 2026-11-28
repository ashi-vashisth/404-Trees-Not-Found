import { useEffect, useRef, useState } from "react";
import { LngLatBounds, Map, Marker, NavigationControl, Popup, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { ScanStarted, Spot } from "../../../shared/types";
import { siamDemo, mockScan, sizeColors, sizeNames } from "./demo";
import { useDroneFlight } from "./DroneFlight";

setWorkerUrl(workerUrl);

type Shade = FeatureCollection<Polygon | MultiPolygon>;
const empty: FeatureCollection<never> = { type: "FeatureCollection", features: [] };
let shadeData: Shade = empty;
const shadeListeners = new Set<(data: Shade) => void>();

/** Person C can call this before or after the map's style loads. */
export function setShadeGeoJSON(featureCollection: Shade) {
  shadeData = featureCollection;
  shadeListeners.forEach((listener) => listener(featureCollection));
}

const bangkok: [number, number] = [100.602, 13.706];
const styleUrl = siamDemo ? "https://tiles.openfreemap.org/styles/liberty" : "https://tiles.openfreemap.org/styles/dark";

export function Map3D({ scan, spots, selected, flightProgress, scanning, onSelect, onRequestScan }: {
  scan: ScanStarted | null;
  spots: Spot[];
  selected: string | null;
  flightProgress: number;
  scanning: boolean;
  onSelect: (id: string) => void;
  onRequestScan?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const markers = useRef(new globalThis.Map<string, Marker>());
  const callbacks = useRef({ onSelect, onRequestScan });
  callbacks.current = { onSelect, onRequestScan };
  const [styleVersion, setStyleVersion] = useState(0);
  const [lowCamera, setLowCamera] = useState(false);
  const [baseUnavailable, setBaseUnavailable] = useState(false);

  useEffect(() => {
    if (!container.current) return;
    let map: Map;
    try {
      map = new Map({
        container: container.current,
        style: { version: 8, sources: {}, layers: [
          { id: "background", type: "background", paint: { "background-color": "#17272c" } },
        ] },
        center: bangkok, zoom: 16, pitch: 53, maxPitch: 75, bearing: -23,
      });
    } catch {
      setBaseUnavailable(true);
      return;
    }
    mapRef.current = map;
    map.addControl(new NavigationControl({ visualizePitch: true }), "top-right");
    const request = new AbortController();
    let mounted = true;
    let popup: Popup | undefined;
    const updateShade = (data: Shade) => map.getSource<import("maplibre-gl").GeoJSONSource>("shade")?.setData(data);
    shadeListeners.add(updateShade);

    map.on("style.load", () => {
      const layers = map.getStyle().layers;
      const building = layers.find((layer) => layer.type === "fill" && layer["source-layer"] === "building");
      if (building?.type === "fill" && !layers.some((layer) => layer.type === "fill-extrusion" && layer["source-layer"] === "building")) {
        map.addLayer({
          id: "rom-buildings", source: building.source, "source-layer": "building",
          type: "fill-extrusion", minzoom: 14,
          paint: {
            "fill-extrusion-color": siamDemo ? "#b3bfb6" : "#435052",
            "fill-extrusion-height": ["to-number", ["get", "render_height"], 0],
            "fill-extrusion-base": ["to-number", ["get", "render_min_height"], 0],
            "fill-extrusion-opacity": 0.78,
          },
        }, layers.find((layer) => layer.type === "symbol")?.id);
      }
      map.addSource("shade", { type: "geojson", data: shadeData });
      map.addLayer({
        id: "rom-shade", source: "shade", type: "fill",
        paint: { "fill-color": "#323c64", "fill-opacity": 0.38, "fill-outline-color": "#323c64" },
      }, map.getStyle().layers.find((layer) => layer.type === "fill-extrusion")?.id);
      map.addSource("scan-route", { type: "geojson", data: empty });
      map.addLayer({
        id: "scan-glow", source: "scan-route", type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#66e6ac", "line-width": 17, "line-blur": 8, "line-opacity": 0.8 },
      });
      map.addLayer({
        id: "scan-route", source: "scan-route", type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": siamDemo ? "#006850" : "#8cf4be", "line-width": 5 },
      });
      setStyleVersion((previous) => previous + 1);
    });

    const timeout = window.setTimeout(() => request.abort(), 7000);
    fetch(styleUrl, { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load OpenFreeMap");
        return response.json();
      })
      .then((style) => { if (mounted) map.setStyle(style, { diff: false }); })
      .catch(() => { if (mounted) setBaseUnavailable(true); })
      .finally(() => window.clearTimeout(timeout));

    function roadAt(point: import("maplibre-gl").Point) {
      return map.queryRenderedFeatures([[point.x - 6, point.y - 6], [point.x + 6, point.y + 6]])
        .some((feature) => feature.sourceLayer === "transportation" || feature.layer.id === "scan-route");
    }

    map.on("mousemove", ({ point }) => {
      map.getCanvas().style.cursor = callbacks.current.onRequestScan && roadAt(point) ? "pointer" : "";
    });
    map.on("click", ({ point, lngLat }) => {
      if (!callbacks.current.onRequestScan || !roadAt(point)) return;
      const body = document.createElement("div");
      const name = document.createElement("p");
      name.textContent = `Mock demo · ${mockScan.streetName}`;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "scan-button";
      button.textContent = "Scan this street";
      button.onclick = () => {
        popup?.remove();
        callbacks.current.onRequestScan?.();
      };
      body.append(name, button);
      popup?.remove();
      popup = new Popup().setLngLat(lngLat).setDOMContent(body).addTo(map);
    });

    const activeMarkers = markers.current;
    return () => {
      mounted = false;
      request.abort();
      window.clearTimeout(timeout);
      shadeListeners.delete(updateShade);
      activeMarkers.forEach((marker) => marker.remove());
      activeMarkers.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource<import("maplibre-gl").GeoJSONSource>("scan-route");
    if (!map || !source) return;
    const coordinates = scan?.line.coordinates ?? [];
    source.setData(coordinates.length > 1 && scan ?
      { type: "Feature", properties: {}, geometry: scan.line } : empty);
    if (coordinates.length === 1) {
      map.jumpTo({ center: coordinates[0], zoom: 16.8 });
    } else if (coordinates.length > 1) {
      const bounds = new LngLatBounds();
      coordinates.forEach((coordinate) => bounds.extend(coordinate));
      map.fitBounds(bounds, { padding: 65, bearing: -23, maxZoom: 17, duration: 0 });
    }
  }, [scan, styleVersion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const ids = new Set(spots.map((spot) => spot.id));
    markers.current.forEach((marker, id) => {
      if (!ids.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    });
    for (const spot of spots) {
      let marker = markers.current.get(spot.id);
      if (!marker) {
        const anchor = document.createElement("div");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "map-pin";
        button.onclick = (event) => {
          event.stopPropagation();
          callbacks.current.onSelect(spot.id);
        };
        anchor.append(button);
        marker = new Marker({ element: anchor }).setLngLat([spot.lng, spot.lat]).addTo(map);
        markers.current.set(spot.id, marker);
      }
      marker.setLngLat([spot.lng, spot.lat]);
      const pin = marker.getElement().firstElementChild as HTMLButtonElement;
      pin.style.setProperty("--pin-color", sizeColors[spot.size]);
      pin.style.setProperty("--pin-size", `${24 + Math.max(0, Math.min(100, spot.priority)) * 0.18}px`);
      pin.setAttribute("aria-label", `${spot.id}, ${sizeNames[spot.size]}, priority ${spot.priority}`);
      pin.setAttribute("aria-pressed", String(selected === spot.id));
      marker.getElement().style.zIndex = selected === spot.id ? "2" : "";
    }
  }, [spots, selected]);

  useDroneFlight(mapRef.current, styleVersion, scanning ? scan?.line : undefined, flightProgress);

  function switchCamera() {
    const map = mapRef.current;
    if (!map) return;
    setLowCamera(!lowCamera);
    map.easeTo({ pitch: lowCamera ? 53 : 72 });
  }

  return <><div className="map" ref={container} aria-label="Bangkok planting map" />
    {styleVersion > 0 && <button type="button" className="camera-button" onClick={switchCamera} aria-pressed={lowCamera}>Low-angle view</button>}
    {baseUnavailable && <p className="map-message" role="status">Bangkok basemap unavailable. You can still explore the scan results.</p>}</>;
}
