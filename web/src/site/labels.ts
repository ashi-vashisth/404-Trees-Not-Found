import type { ExpressionSpecification, LayerSpecification, Map } from "maplibre-gl";

/** OpenFreeMap vector tiles and fonts: free, no key. */
export const OSM_TILES = "https://tiles.openfreemap.org/planet";
export const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

// English name first (the fonts have no Thai glyphs), falling back to the local name.
const name: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];
const halo = { "text-color": "#ffffff", "text-halo-color": "rgba(0,0,0,0.75)", "text-halo-width": 1.4 };

/**
 * Google-Maps-style hybrid overlay on satellite imagery: road lines when zoomed out,
 * road names, districts and neighbourhoods, BTS/MRT stations, rivers.
 */
export function labelLayers(source: string): LayerSpecification[] {
  return [
    { id: "lbl-roads", type: "line", source, "source-layer": "transportation",
      filter: ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary", "tertiary"], true, false],
      paint: {
        "line-color": ["match", ["get", "class"], ["motorway", "trunk"], "#f6c55a", "primary", "#f3dc8c", "#ffffff"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.6, 13, 1.6, 16, 3],
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 9, 0.8, 15, 0.55, 16.5, 0],
      } },
    { id: "lbl-water", type: "symbol", source, "source-layer": "water_name", minzoom: 11,
      layout: { "text-field": name, "text-font": ["Noto Sans Italic"], "text-size": 12, "symbol-placement": "line" },
      paint: { ...halo, "text-color": "#bfe3ff" } },
    { id: "lbl-road-names", type: "symbol", source, "source-layer": "transportation_name", minzoom: 13,
      filter: ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary", "tertiary", "minor"], true, false],
      layout: { "text-field": name, "text-font": ["Noto Sans Regular"], "symbol-placement": "line",
        "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10, 17, 13], "text-max-angle": 30 },
      paint: halo },
    { id: "lbl-transit", type: "symbol", source, "source-layer": "poi", minzoom: 12,
      filter: ["all", ["==", ["get", "class"], "railway"], ["has", "name"]],
      layout: { "text-field": name, "text-font": ["Noto Sans Bold"], "text-size": 12, "text-anchor": "top", "text-offset": [0, 0.4] },
      paint: { ...halo, "text-color": "#dff7e4" } },
    { id: "lbl-neighbourhoods", type: "symbol", source, "source-layer": "place", minzoom: 12,
      filter: ["match", ["get", "class"], ["suburb", "quarter", "neighbourhood"], true, false],
      layout: { "text-field": name, "text-font": ["Noto Sans Regular"], "text-size": 12, "text-transform": "uppercase", "text-letter-spacing": 0.08 },
      paint: halo },
    { id: "lbl-districts", type: "symbol", source, "source-layer": "place", minzoom: 8, maxzoom: 14,
      filter: ["match", ["get", "class"], ["town", "village", "suburb"], true, false],
      layout: { "text-field": name, "text-font": ["Noto Sans Bold"], "text-size": ["interpolate", ["linear"], ["zoom"], 8, 11, 13, 14] },
      paint: halo },
    { id: "lbl-cities", type: "symbol", source, "source-layer": "place", maxzoom: 12,
      filter: ["==", ["get", "class"], "city"],
      layout: { "text-field": name, "text-font": ["Noto Sans Bold"], "text-size": ["interpolate", ["linear"], ["zoom"], 6, 13, 11, 20] },
      paint: halo },
  ];
}

/** Add the vector source (if missing) and the label layers on top of the map. */
export function addLabels(map: Map, source = "osm") {
  if (!map.getSource(source)) map.addSource(source, { type: "vector", url: OSM_TILES, attribution: "© OpenStreetMap contributors · OpenFreeMap" });
  for (const layer of labelLayers(source)) if (!map.getLayer(layer.id)) map.addLayer(layer);
}
