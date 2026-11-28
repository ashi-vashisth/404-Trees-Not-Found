import type { Species } from "../../../shared/types";

// Young street trees grow quickly at first, then approach their mature size.
// At year 15 this curve reaches about 93% of the listed mature dimensions.
const GROWTH_RATE_PER_YEAR = 0.18;

function growthFraction(years: number): number {
  if (!Number.isFinite(years) || years <= 0) return 0;
  return 1 - Math.exp(-GROWTH_RATE_PER_YEAR * years);
}

export function heightAt(species: Species, years: number): number {
  return species.matureHeightM * growthFraction(years);
}

export function canopyAt(species: Species, years: number): number {
  return species.canopyRadiusM * growthFraction(years);
}
