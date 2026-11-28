import type { Species, Spot } from "../../../shared/types";
import type { Cell } from "../flight/geography";
import { canopyAt } from "../sim/growth";
import { shadeHours } from "../sim/shade";
import { CO2_KG_PER_MATURE_TREE_YEAR, MIN_SPACING_M, SHADE_DATE } from "./analysis";

/** A tree placed in the survey site, in local metres (x east, z south). */
export interface SurveyTree {
  id: string;
  x: number;
  z: number;
  lng: number;
  lat: number;
  species: Species;
  size: "large" | "medium" | "small";
  cellReason: string;
}

const TIERS: { size: SurveyTree["size"]; ids: string[] }[] = [
  { size: "large", ids: ["yangna", "pradu", "yomhin"] },
  { size: "medium", ids: ["inthanin", "pikul", "wa", "ratchaphruek"] },
  { size: "small", ids: ["jik", "sok"] },
];

export function toLngLat(center: number[], x: number, z: number): [number, number] {
  const [lng, lat] = center;
  return [lng + x / (111_320 * Math.cos((lat * Math.PI) / 180)), lat - z / 110_574];
}

/**
 * Greedy planting on the surveyed cells. Largest canopy first; a tree is placed only if
 * every cell under its root zone (60% of the crown radius) is open planting ground and it
 * stands at least one crown radius plus the neighbour's from every other tree.
 */
export function planSurvey(cells: Cell[], center: number[], catalog: Map<string, Species>): SurveyTree[] {
  const byKey = new Map(cells.map((c) => [`${c.col},${c.row}`, c]));
  const at = (x: number, z: number) => byKey.get(`${Math.round((x + 78) / 4)},${Math.round((z + 48) / 4)}`);
  const trees: SurveyTree[] = [];
  for (const tier of TIERS) {
    const options = tier.ids.map((id) => catalog.get(id)).filter((s): s is Species => !!s);
    if (!options.length) continue;
    const radius = Math.max(MIN_SPACING_M / 2, Math.max(...options.map((s) => s.canopyRadiusM)));
    let turn = 0;
    for (let z = -48; z <= 48; z += 2) for (let x = -78; x <= 78; x += 2) {
      const root = radius * 0.6;
      let ok = true;
      for (let dz = -root; dz <= root && ok; dz += 2) for (let dx = -root; dx <= root && ok; dx += 2) {
        if (dx * dx + dz * dz > root * root) continue;
        const c = at(x + dx, z + dz);
        if (!c || c.verdict !== "candidate") ok = false;
      }
      if (!ok) continue;
      const species = options[turn % options.length];
      const r = Math.max(MIN_SPACING_M / 2, species.canopyRadiusM);
      if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (r + Math.max(MIN_SPACING_M / 2, t.species.canopyRadiusM)) ** 2)) continue;
      const [lng, lat] = toLngLat(center, x, z);
      trees.push({ id: `tree-${trees.length + 1}`, x, z, lng, lat, species, size: tier.size, cellReason: at(x, z)!.reason });
      turn++;
    }
  }
  return trees;
}

export interface SurveySummary {
  trees: number;
  bySize: Record<SurveyTree["size"], number>;
  speciesMix: { species: Species; trees: number }[];
  nativeShare: number;
  canopyM2: number;
  co2KgYear: number;
  shadeHours: number;
}

const noon = () => new Date(Date.UTC(2026, SHADE_DATE.month - 1, SHADE_DATE.day, 5));

export function summarise(trees: SurveyTree[], years: number): SurveySummary {
  const bySize = { large: 0, medium: 0, small: 0 };
  const mix = new Map<string, { species: Species; trees: number }>();
  let canopy = 0, co2 = 0, shade = 0, native = 0;
  for (const t of trees) {
    bySize[t.size]++;
    const m = mix.get(t.species.id) ?? { species: t.species, trees: 0 };
    m.trees++;
    mix.set(t.species.id, m);
    const crown = canopyAt(t.species, years), growth = crown / t.species.canopyRadiusM;
    canopy += Math.PI * crown * crown;
    co2 += CO2_KG_PER_MATURE_TREE_YEAR * growth * growth;
    shade += shadeHours({ lng: t.lng, lat: t.lat } as Spot, t.species, years, noon());
    if (t.species.native) native++;
  }
  return {
    trees: trees.length, bySize, speciesMix: [...mix.values()].sort((a, b) => b.trees - a.trees),
    nativeShare: trees.length ? native / trees.length : 0, canopyM2: canopy, co2KgYear: co2, shadeHours: shade,
  };
}
