import { distance } from "@turf/turf";
import type { Position, Species, Spot, SpotSize } from "../../../shared/types";
import { canopyAt } from "../sim/growth";
import { shadeHours } from "../sim/shade";

/** Street trees need roughly one mature canopy diameter between trunks. */
export const MIN_SPACING_M = 6;
/** Commonly cited average uptake of a mature urban tree. An estimate only. */
export const CO2_KG_PER_MATURE_TREE_YEAR = 22;
/** The scan samples every 25 m, so one assessment vouches for at most 25 m of footpath. */
export const MAX_STRETCH_M = 25;
/** The hot-season day the shade model uses. */
export const SHADE_DATE = { month: 4, day: 15 };

export function spacingFor(species: Species): number {
  return Math.max(MIN_SPACING_M, 2 * species.canopyRadiusM);
}

/**
 * Length of footpath each sample stands for: half the distance to the
 * previous sample plus half the distance to the next one, along the scan.
 */
export function stretchLengths(points: Position[]): number[] {
  const gaps = points.slice(1).map((point, i) => distance(points[i], point, { units: "meters" }));
  return points.map((_, i) => ((gaps[i - 1] ?? gaps[i] ?? 0) + (gaps[i] ?? gaps[i - 1] ?? 0)) / 2);
}

/** Trees that fit in one stretch at the species' mature spacing. */
export function treesInStretch(spot: Spot, species: Species | undefined, stretchM: number): number {
  if (spot.size === "none" || !species) return 0;
  return Math.max(1, Math.floor(stretchM / spacingFor(species)));
}

export interface SpotAnalysis {
  spot: Spot;
  species?: Species;
  stretchM: number;
  trees: number;
  spacingM: number | null;
  shadeHours: number;
  canopyM2: number;
  co2KgYear: number;
}

export interface SiteAnalysis {
  spots: SpotAnalysis[];
  assessed: number;
  noPhoto: number;
  scannedM: number;
  plantable: number;
  assessedM: number;
  trees: number;
  bySize: Record<SpotSize, number>;
  treesBySize: Record<SpotSize, number>;
  constraints: { label: string; count: number }[];
  speciesMix: { species: Species; trees: number }[];
  nativeShare: number;
  transitSpots: number;
  shadeHours: number;
  canopyM2: number;
  co2KgYear: number;
}

// Noon in Bangkok on the hot-season day; shadeHours only reads the date.
const hotSeasonDate = () => new Date(Date.UTC(2026, SHADE_DATE.month - 1, SHADE_DATE.day, 5));

export function analyseSite(
  spots: Spot[],
  route: Position[],
  catalog: Map<string, Species>,
  ageYears: number,
  noPhoto = 0,
): SiteAnalysis {
  // Each spot owns the stretch of route nearest to it.
  const ordered = spots.map((spot) => ({ spot, index: nearestIndex(route, [spot.lng, spot.lat]) }));
  const lengths = stretchLengths(route);
  const stretch = ordered.map(({ index }) => Math.min(MAX_STRETCH_M, lengths[index] ?? 0));

  const rows = ordered.map(({ spot }, i): SpotAnalysis => {
    const species = spot.speciesId ? catalog.get(spot.speciesId) : undefined;
    const trees = treesInStretch(spot, species, stretch[i]);
    const crown = species ? canopyAt(species, ageYears) : 0;
    const growth = species ? crown / species.canopyRadiusM : 0;
    return {
      spot, species, stretchM: stretch[i], trees,
      spacingM: species && trees ? spacingFor(species) : null,
      shadeHours: species && trees ? shadeHours(spot, species, ageYears, hotSeasonDate()) : 0,
      canopyM2: trees * Math.PI * crown * crown,
      co2KgYear: trees * CO2_KG_PER_MATURE_TREE_YEAR * growth * growth,
    };
  });

  const sizes: SpotSize[] = ["large", "medium", "small", "none"];
  const bySize = Object.fromEntries(sizes.map((s) => [s, 0])) as Record<SpotSize, number>;
  const treesBySize = { ...bySize };
  rows.forEach(({ spot, trees }) => { bySize[spot.size]++; treesBySize[spot.size] += trees; });

  const mix = new Map<string, { species: Species; trees: number }>();
  rows.forEach(({ species, trees }) => {
    if (!species || !trees) return;
    const entry = mix.get(species.id) ?? { species, trees: 0 };
    entry.trees += trees;
    mix.set(species.id, entry);
  });
  const trees = rows.reduce((sum, row) => sum + row.trees, 0);
  const nativeTrees = rows.reduce((sum, row) => sum + (row.species?.native ? row.trees : 0), 0);
  const c = spots.map((spot) => spot.conditions);
  const total = lengths.reduce((sum, value) => sum + value, 0);

  return {
    spots: rows,
    assessed: spots.length,
    noPhoto,
    scannedM: route.length > 1 ? total - (lengths[0] + lengths[lengths.length - 1]) / 2 : 0,
    assessedM: stretch.reduce((sum, value) => sum + value, 0),
    plantable: rows.filter((row) => row.trees > 0).length,
    trees,
    bySize,
    treesBySize,
    constraints: [
      { label: "Pavement under 1.5 m", count: c.filter((x) => x.pavementWidthM !== null && x.pavementWidthM < 1.5).length },
      { label: "Overhead wires (small trees only)", count: c.filter((x) => x.overheadWires).length },
      { label: "Driveway or vehicle entrance", count: c.filter((x) => x.driveway).length },
      { label: "High flood risk (flood-tolerant species)", count: c.filter((x) => x.floodRisk === "high").length },
      { label: "Pavement width unknown", count: c.filter((x) => x.pavementWidthM === null).length },
    ],
    speciesMix: [...mix.values()].sort((a, b) => b.trees - a.trees),
    nativeShare: trees ? nativeTrees / trees : 0,
    transitSpots: rows.filter(({ spot, trees: n }) => n > 0 &&
      ((spot.conditions.nearBusStopM ?? Infinity) <= 100 || (spot.conditions.nearStationM ?? Infinity) <= 150)).length,
    shadeHours: rows.reduce((sum, row) => sum + row.shadeHours * row.trees, 0),
    canopyM2: rows.reduce((sum, row) => sum + row.canopyM2, 0),
    co2KgYear: rows.reduce((sum, row) => sum + row.co2KgYear, 0),
  };
}

function nearestIndex(route: Position[], point: Position) {
  let best = 0, bestD = Infinity;
  route.forEach(([lng, lat], i) => {
    const d = (lng - point[0]) ** 2 + (lat - point[1]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
