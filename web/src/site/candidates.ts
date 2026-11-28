import { area, centroid, distance } from "@turf/turf";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import type { LngLatBounds, Map } from "maplibre-gl";

/** Open ground per tree, measured on the Lat Krabang drone survey (4,512 m² → 31 trees). */
export const M2_PER_TREE = 146;
export const MIN_AREA_M2 = 400;

export interface Candidate {
  id: string;
  lng: number;
  lat: number;
  kind: string;
  name?: string;
  city?: string;
  areaM2: number;
  trees: number;
  buildingsNear: number;
  /** True when buildings were estimated from land use (city zoom), not counted. */
  estimated: boolean;
  transitM: number | null;
  score: number;
  outline: Polygon | MultiPolygon;
}

/** Impact score, 0–100. Printed on screen next to the ranking. */
export function impactScore(buildingsNear: number, trees: number, transitM: number | null) {
  const people = Math.min(1, buildingsNear / 60);            // mapped buildings within 300 m (OSM maps only part of Bangkok's buildings)
  const room = Math.min(1, trees / 50);                       // how many trees fit
  const transit = transitM === null ? 0 : Math.max(0, Math.min(1, (1500 - transitM) / 1200)); // ≤300 m = 1, ≥1.5 km = 0
  return Math.round(100 * (0.45 * people + 0.35 * room + 0.2 * transit));
}

const OPEN = new Set(["grass", "park", "recreation_ground", "meadow", "village_green", "pitch"]);

/**
 * Candidate planting sites in the current view, from the OpenStreetMap vector tiles the map
 * has loaded: mapped open ground (grass, parks, meadows) scored by how many buildings are
 * around it, how many trees fit, and how close a station or bus stop is.
 */
export function findCandidates(map: Map, source: string, bounds: LngLatBounds): Candidate[] {
  const inView = (lng: number, lat: number) => bounds.contains([lng, lat]);
  const polys = (["landcover", "park", "landuse"] as const).flatMap((layer) =>
    map.querySourceFeatures(source, { sourceLayer: layer }).filter((f) =>
      (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon") &&
      (layer === "park" || OPEN.has(String(f.properties.subclass ?? f.properties.class ?? "")))));

  // Building centroids into a ~100 m grid for fast "how many buildings nearby" counts.
  const grid = new globalThis.Map<string, number>();
  const cell = 0.001;
  for (const b of map.querySourceFeatures(source, { sourceLayer: "building" })) {
    const g = b.geometry;
    const ring = g.type === "Polygon" ? g.coordinates[0] : g.type === "MultiPolygon" ? g.coordinates[0][0] : null;
    if (!ring?.length) continue;
    const key = `${Math.round(ring[0][0] / cell)},${Math.round(ring[0][1] / cell)}`;
    grid.set(key, (grid.get(key) ?? 0) + 1);
  }
  // Zoomed out to city level the tiles carry no buildings; estimate them from residential and
  // commercial land instead (about one building per 250 m² of built-up land).
  const coarse = grid.size === 0;
  if (coarse) {
    for (const f of map.querySourceFeatures(source, { sourceLayer: "landuse" })) {
      if (!["residential", "commercial", "retail", "industrial"].includes(String(f.properties.class))) continue;
      if (f.geometry.type !== "Polygon" && f.geometry.type !== "MultiPolygon") continue;
      const feat = { type: "Feature", properties: {}, geometry: f.geometry } as Feature<Polygon | MultiPolygon>;
      const [x, y] = centroid(feat).geometry.coordinates;
      const key = `${Math.round(x / cell)},${Math.round(y / cell)}`;
      grid.set(key, (grid.get(key) ?? 0) + area(feat) / 250 / 9);
    }
  }
  const transit = map.querySourceFeatures(source, { sourceLayer: "poi" })
    .filter((p) => p.geometry.type === "Point" && ["railway", "bus"].includes(String(p.properties.class)))
    .map((p) => (p.geometry as GeoJSON.Point).coordinates);

  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const f of polys) {
    const geom = f.geometry as Polygon | MultiPolygon;
    const feature = { type: "Feature", properties: {}, geometry: geom } as Feature<Polygon | MultiPolygon>;
    const [lng, lat] = centroid(feature).geometry.coordinates;
    if (!inView(lng, lat)) continue;
    const key = String(f.id ?? `${lng.toFixed(4)},${lat.toFixed(4)}`);
    if (seen.has(key)) continue;
    seen.add(key);
    const m2 = Math.min(200_000, area(feature));
    if (m2 < MIN_AREA_M2) continue;
    let near = 0;
    const cx = Math.round(lng / cell), cy = Math.round(lat / cell);
    for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) near += grid.get(`${cx + dx},${cy + dy}`) ?? 0;
    let best: number | null = null;
    for (const t of transit) {
      const d = distance([lng, lat], t, { units: "meters" });
      if (best === null || d < best) best = d;
    }
    const trees = Math.floor(m2 / M2_PER_TREE);
    out.push({
      id: key, lng, lat, kind: String(f.properties.subclass ?? f.properties.class ?? "park"),
      name: (f.properties["name:en"] ?? f.properties.name_en ?? f.properties.name) as string | undefined,
      areaM2: m2, trees, buildingsNear: Math.round(near), estimated: coarse, transitM: best, score: impactScore(near, trees, best), outline: geom,
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

import bangkok from "./candidates-bangkok.json";

/** Bangkok candidates swept at full detail (zoom 14), so the city view shows every site at once. */

export function bangkokCandidates(bounds: LngLatBounds): Candidate[] {
  return (bangkok.rows as [number, number, number, number, number, number | null, number, string, string | null][])
    .filter(([lng, lat]) => bounds.contains([lng, lat]))
    .map(([lng, lat, areaM2, trees, buildingsNear, transitM, , kind, name]) => ({
      id: `bkk-${lng},${lat}`, lng, lat, kind, name: name ?? undefined, areaM2, trees, buildingsNear, transitM,
      estimated: false, score: impactScore(buildingsNear, trees, transitM),
      outline: { type: "Polygon", coordinates: [] },
    }));
}

/** Give unnamed sites a readable name from the nearest neighbourhood or district label in the tiles. */
export function nameSites(map: Map, source: string, list: Candidate[]) {
  const places = map.querySourceFeatures(source, { sourceLayer: "place" })
    .filter((p) => p.geometry.type === "Point" && ["suburb", "quarter", "neighbourhood", "town", "village"].includes(String(p.properties.class)))
    .map((p) => ({ at: (p.geometry as GeoJSON.Point).coordinates,
      name: String(p.properties["name:en"] ?? p.properties.name_en ?? p.properties["name:latin"] ?? p.properties.name ?? "") }))
    .filter((p) => p.name);
  const label: Record<string, string> = { grass: "Grass verge", park: "Park", recreation_ground: "Recreation ground", pitch: "Sports field", meadow: "Meadow", village_green: "Green" };
  for (const c of list) {
    if (c.name) continue;
    let best: { name: string; d: number } | null = null;
    for (const p of places) {
      const d = (p.at[0] - c.lng) ** 2 + (p.at[1] - c.lat) ** 2;
      if (!best || d < best.d) best = { name: p.name, d };
    }
    // Only borrow a place name within ~2 km; zoomed out, the tiles carry few labels.
    c.name = `${label[c.kind] ?? "Open ground"}${best && best.d < 0.018 ** 2 ? ` in ${best.name}` : ""}`;
  }
  return list;
}

import regions from "./candidates-regional.json";

/** Representative city sites visible before detailed vector tiles have loaded. */
export const regionalSites: Candidate[] = regions.sites.map(s => ({
  ...s, id: `regional-${s.lng},${s.lat}`, name: s.name ?? undefined,
  score: impactScore(s.buildingsNear, s.trees, s.transitM),
  outline: { type: "Polygon", coordinates: [] },
}));

export function siteLabel(c: Candidate) {
  const kind = c.kind.replaceAll("_", " ");
  return c.name || (c.city ? `${c.city} · ${kind}` : `${kind} at ${c.lat.toFixed(4)}°, ${c.lng.toFixed(4)}°`);
}
