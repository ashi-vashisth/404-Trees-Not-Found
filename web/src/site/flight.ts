import { buffer, lineSliceAlong, lineString, length } from "@turf/turf";
import type { Feature, Polygon as GeoPolygon } from "geojson";
import type { Position } from "../../../shared/types";
import { FLIGHT_ALTITUDE_M, type Craft } from "./DroneFleet";

const M_PER_DEG = 111_320;

/** Point on the path `along` metres from its start, shifted `across` metres to the right. */
export function pointAlong(path: Position[], along: number, across = 0): { position: Position; heading: number } {
  let walked = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const k = Math.cos((a[1] * Math.PI) / 180);
    const dx = (b[0] - a[0]) * M_PER_DEG * k, dy = (b[1] - a[1]) * M_PER_DEG;
    const seg = Math.hypot(dx, dy);
    if (walked + seg >= along || i === path.length - 2) {
      const t = seg ? Math.max(0, Math.min(1, (along - walked) / seg)) : 0;
      const nx = dy / seg, ny = -dx / seg; // right-hand normal
      const x = dx * t + nx * across, y = dy * t + ny * across;
      return { position: [a[0] + x / (M_PER_DEG * k), a[1] + y / M_PER_DEG], heading: Math.atan2(dx, dy) };
    }
    walked += seg;
  }
  return { position: path[0], heading: 0 };
}

export function pathLength(path: Position[]) {
  return path.length > 1 ? length(lineString(path), { units: "meters" }) : 0;
}

// Diamond formation: lead, two wingmen across the road, one trailing. Metres.
const FORMATION: [along: number, across: number][] = [[0, 0], [-14, -5.5], [-14, 5.5], [-28, 0]];

export function formation(path: Position[], lead: number, time: number): Craft[] {
  return FORMATION.map(([a, c], i) => {
    const { position, heading } = pointAlong(path, Math.max(0, lead + a), c + Math.sin(time * 0.9 + i) * 0.6);
    return { position, heading, altitude: FLIGHT_ALTITUDE_M + i * 1.5 + Math.sin(time * 1.7 + i * 2) * 0.4 };
  });
}

/** Camera footprint of each drone on the ground (about 16 m × 12 m at this height). */
export function footprints(craft: Craft[]): GeoPolygon[] {
  return craft.map(({ position: [lng, lat], heading }) => {
    const k = Math.cos((lat * Math.PI) / 180);
    const corner = (x: number, y: number): Position => {
      const rx = x * Math.cos(heading) + y * Math.sin(heading), ry = -x * Math.sin(heading) + y * Math.cos(heading);
      return [lng + rx / (M_PER_DEG * k), lat + ry / M_PER_DEG];
    };
    const ring = [corner(-6, -8), corner(6, -8), corner(6, 8), corner(-6, 8)];
    return { type: "Polygon", coordinates: [[...ring, ring[0]]] };
  });
}

/** The strip of street already mapped. */
export function mappedSwath(path: Position[], upto: number): Feature<GeoPolygon> | null {
  if (path.length < 2 || upto < 5) return null;
  const slice = lineSliceAlong(lineString(path), 0, upto / 1000);
  return buffer(slice, 0.013, { units: "kilometers", steps: 4 }) as Feature<GeoPolygon> | null;
}
