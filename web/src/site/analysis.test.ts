import { describe, expect, it } from "vitest";
import type { Position, Species, Spot } from "../../../shared/types";
import mock from "../../../data/mock/spots.json";
import speciesData from "../../../data/species.json";
import { analyseSite, spacingFor, stretchLengths, treesInStretch } from "./analysis";

const catalog = new Map((speciesData as Species[]).map((s) => [s.id, s]));
const spots = (mock as { spots: Spot[] }).spots;
const inthanin = catalog.get("inthanin")!;
const yangna = catalog.get("yangna")!;

describe("capacity", () => {
  it("spaces trees one mature canopy diameter apart", () => {
    expect(spacingFor(inthanin)).toBe(10);
    expect(spacingFor(yangna)).toBe(16);
  });

  it("fits 2 medium trees in a 24 m verge, not 4-6", () => {
    expect(treesInStretch(spots[3], inthanin, 24)).toBe(2);
  });

  it("fits nothing where the rules say no tree", () => {
    expect(treesInStretch(spots[2], undefined, 50)).toBe(0);
  });

  it("splits a route into stretches that add up to its length", () => {
    const route: Position[] = [[100.6, 13.7], [100.6, 13.70025], [100.6, 13.7005]];
    const lengths = stretchLengths(route);
    expect(lengths[1]).toBeCloseTo(27.8, 0);
    expect(lengths[0]).toBeCloseTo(lengths[1], 0);
  });

  it("never fits more trees than the street length allows", () => {
    const route = spots.map((s) => [s.lng, s.lat] as Position);
    const site = analyseSite(spots, route, catalog, 10);
    expect(site.assessed).toBe(15);
    expect(site.trees).toBeLessThanOrEqual(Math.ceil((site.scannedM + 80) / 6));
    expect(site.bySize.none).toBe(2);
    site.spots.forEach((row) => {
      if (row.spacingM) expect(row.trees * row.spacingM).toBeLessThanOrEqual(row.stretchM + row.spacingM);
    });
  });
});
