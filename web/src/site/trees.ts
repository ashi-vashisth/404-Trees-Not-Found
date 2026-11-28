import { along, circle, length, lineString, nearestPointOnLine, point } from "@turf/turf";
import type { Feature, FeatureCollection, Polygon as GeoPolygon } from "geojson";
import type { Position, Species, Spot, SpotSize } from "../../../shared/types";
import { canopyAt, heightAt } from "../sim/growth";
import { shadowPolygon } from "../sim/shade";
import type { SpotAnalysis } from "./analysis";

export interface PlacedTree {
  spotId: string;
  lng: number;
  lat: number;
  species: Species;
  size: SpotSize;
}

/** Spread each spot's trees along the route at the species' spacing, centred on the spot. */
export function placeTrees(rows: SpotAnalysis[], route: Position[]): PlacedTree[] {
  if (route.length < 2) return rows.filter((r) => r.trees && r.species).map((r) => ({
    spotId: r.spot.id, lng: r.spot.lng, lat: r.spot.lat, species: r.species!, size: r.spot.size,
  }));
  const line = lineString(route);
  const total = length(line, { units: "meters" });
  const trees: PlacedTree[] = [];
  for (const row of rows) {
    if (!row.trees || !row.species || !row.spacingM) continue;
    const at = nearestPointOnLine(line, point([row.spot.lng, row.spot.lat]), { units: "meters" }).properties.location;
    for (let k = 0; k < row.trees; k++) {
      const offset = (k - (row.trees - 1) / 2) * row.spacingM;
      const d = Math.max(0, Math.min(total, at + offset));
      const [lng, lat] = row.trees === 1 ? [row.spot.lng, row.spot.lat] : along(line, d, { units: "meters" }).geometry.coordinates;
      trees.push({ spotId: row.spot.id, lng, lat, species: row.species, size: row.spot.size });
    }
  }
  return trees;
}

// Leaf tones per species, from dark dipterocarp green to the paler jik and sok.
const leaf: Record<string, string> = {
  yangna: "#35552c", pradu: "#3f6330", yomhin: "#46683a", tamarind: "#4c6b34", inthanin: "#4f7337",
  pikul: "#3d5e33", wa: "#40623a", ratchaphruek: "#5a7a3a", jik: "#55773c", sok: "#4b6d38",
};
const SLICES = 5;

type Props = { color?: string; base?: number; height?: number; spotId?: string };

/** 3D crowns, trunks and sun shadows for every placed tree at a time and age. */
export function treeLayers(trees: PlacedTree[], date: Date, years: number) {
  const crowns: Feature<GeoPolygon, Props>[] = [];
  const trunks: Feature<GeoPolygon, Props>[] = [];
  const shadows: Feature<GeoPolygon, Props>[] = [];
  for (const tree of trees) {
    const h = heightAt(tree.species, years), r = canopyAt(tree.species, years);
    if (h <= 0.2 || r <= 0.1) continue;
    const at: Position = [tree.lng, tree.lat];
    // Stack slices of an ellipsoid so the crown reads round, not as a cylinder.
    const bottom = h * 0.4, mid = (bottom + h) / 2, half = (h - bottom) / 2;
    for (let i = 0; i < SLICES; i++) {
      const z0 = bottom + (i / SLICES) * (h - bottom), z1 = bottom + ((i + 1) / SLICES) * (h - bottom);
      const zc = (z0 + z1) / 2, k = Math.sqrt(Math.max(0.05, 1 - ((zc - mid) / half) ** 2));
      crowns.push({ ...circle(at, (r * k) / 1000, { steps: 18 }), properties: {
        color: leaf[tree.species.id] ?? "#456a35", base: z0, height: z1, spotId: tree.spotId } } as Feature<GeoPolygon, Props>);
    }
    trunks.push({ ...circle(at, Math.max(0.12, r * 0.07) / 1000, { steps: 8 }), properties: {
      color: "#6a5a4a", base: 0, height: h * 0.45, spotId: tree.spotId } } as Feature<GeoPolygon, Props>);
    const shadow = shadowPolygon({ lng: tree.lng, lat: tree.lat } as Spot, tree.species, date, years);
    if (shadow) shadows.push({ type: "Feature", properties: { spotId: tree.spotId }, geometry: shadow });
  }
  const fc = (features: Feature<GeoPolygon, Props>[]): FeatureCollection<GeoPolygon, Props> => ({ type: "FeatureCollection", features });
  return { crowns: fc(crowns), trunks: fc(trunks), shadows: fc(shadows) };
}
