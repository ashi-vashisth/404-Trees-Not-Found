import { bboxPolygon, booleanIntersects } from "@turf/turf";
import type { Map } from "maplibre-gl";
import type { Mission } from "../fleet/missions";
import { sites, type Site, type Way } from "../flight/geography";

/**
 * Turn any candidate site into a drone survey: read the OpenStreetMap features around it from
 * the map's loaded vector tiles and convert them to the survey's site format (local metres,
 * x east and z south of the centre), so the same 3D survey and planting report run anywhere.
 */
const KEY = "rom-custom-site";
const RADIUS_M = 260;

function tagsFor(layer: string, p: Record<string, unknown>): Way["tags"] | null {
  const cls = String(p.class ?? "");
  if (layer === "building") return { building: "yes", height: p.render_height ? String(p.render_height) : undefined };
  if (layer === "transportation") {
    if (["rail", "transit"].includes(cls)) return { railway: "rail" };
    const highway = ({ motorway: "primary", trunk: "primary", primary: "primary", secondary: "secondary", tertiary: "secondary",
      minor: "residential", service: "service", path: "footway", track: "service" } as Record<string, string>)[cls];
    const name = p["name:en"] ?? p.name_en ?? p.name;
    return highway ? { highway, name: typeof name === "string" ? name : undefined } : null;
  }
  if (layer === "water") return { natural: "water" };
  if (layer === "waterway") return { waterway: cls || "stream" };
  if (layer === "park") return { landuse: "grass" };
  if (layer === "landcover" || layer === "landuse") {
    if (["grass", "meadow", "village_green", "park"].includes(String(p.subclass ?? cls))) return { landuse: "grass" };
    if (cls === "grass") return { landuse: "grass" };
    if (cls === "wood") return { natural: "wood" };
    if (cls === "farmland") return { landuse: "farmland" };
  }
  return null;
}

export function extractSite(map: Map, source: string, center: [number, number]): Site {
  const [lng0, lat0] = center;
  const kx = 111_320 * Math.cos((lat0 * Math.PI) / 180), kz = 110_574;
  const local = ([lng, lat]: number[]) => [Math.round((lng - lng0) * kx * 10) / 10, Math.round(-(lat - lat0) * kz * 10) / 10];
  const window = bboxPolygon([lng0 - RADIUS_M / kx, lat0 - RADIUS_M / kz,
    lng0 + RADIUS_M / kx, lat0 + RADIUS_M / kz]);
  const ways: Way[] = [];
  let id = 1;
  for (const layer of ["building", "transportation", "water", "waterway", "park", "landcover", "landuse"]) {
    for (const f of map.querySourceFeatures(source, { sourceLayer: layer })) {
      const tags = tagsFor(layer, f.properties);
      if (!tags) continue;
      const g = f.geometry;
      if (g.type === "Polygon" || g.type === "MultiPolygon") {
        for (const rings of g.type === "Polygon" ? [g.coordinates] : g.coordinates) {
          if (!booleanIntersects(window, { type: "Polygon", coordinates: rings })) continue;
          const [points, ...holes] = rings.map(ring => ring.map(local));
          ways.push({ id: id++, tags, points, ...(holes.length ? { holes } : {}) });
        }
      } else if (g.type === "LineString" || g.type === "MultiLineString") {
        for (const line of g.type === "LineString" ? [g.coordinates] : g.coordinates) {
          if (booleanIntersects(window, { type: "LineString", coordinates: line })) {
            ways.push({ id: id++, tags, points: line.map(local) });
          }
        }
      }
    }
  }
  return { id: "C", center, ways };
}

export function saveCustomSurvey(site: Site, title: string, district: string) {
  sessionStorage.setItem(KEY, JSON.stringify({ site, title, district }));
}

/** The custom site saved by the Thailand map, registered so the survey renderer can load it. */
export function loadCustomSurvey(): Mission | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  const { site, title, district } = JSON.parse(raw) as { site: Site; title: string; district: string };
  sites.C = site;
  const at = site.center as [number, number];
  return { id: "C", district, title, terrain: "Open land", from: at, to: at };
}
