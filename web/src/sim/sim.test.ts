import { describe, expect, it } from "vitest";
import spotsFixture from "../../../data/mock/spots.json";
import type { Spot } from "../../../shared/types";
import { canopyAt, heightAt } from "./growth";
import { shadowPolygon } from "./shade";
import { species as speciesList } from "./species";

const spots = spotsFixture.spots as Spot[];
const spot = spots.find((candidate) => candidate.speciesId !== null)!;
const species = speciesList.find((candidate) => candidate.id === spot.speciesId)!;
const dateAtBangkok = (hour: number) =>
  new Date(`2026-04-15T${String(hour).padStart(2, "0")}:00:00+07:00`);

function haversineMeters(a: [number, number], b: [number, number]): number {
  const radians = (value: number) => (value * Math.PI) / 180;
  const lat1 = radians(a[1]);
  const lat2 = radians(b[1]);
  const dLat = lat2 - lat1;
  const dLng = radians(b[0] - a[0]);
  const term = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(term), Math.sqrt(1 - term));
}

function ringCenter(ring: number[][]): [number, number] {
  const points = ring.slice(0, -1);
  return [
    points.reduce((sum, [lng]) => sum + lng, 0) / points.length,
    points.reduce((sum, [, lat]) => sum + lat, 0) / points.length,
  ];
}

describe("tree growth", () => {
  it("grows monotonically toward the mature dimensions", () => {
    const ages = [0, 1, 3, 5, 10, 15, 30];
    const heights = ages.map((age) => heightAt(species, age));
    const canopies = ages.map((age) => canopyAt(species, age));

    expect(heights[0]).toBe(0);
    expect(canopies[0]).toBe(0);
    expect(heights.every((value, i) => i === 0 || value > heights[i - 1])).toBe(true);
    expect(canopies.every((value, i) => i === 0 || value > canopies[i - 1])).toBe(true);
    expect(heightAt(species, 100)).toBeLessThan(species.matureHeightM);
    expect(canopyAt(species, 100)).toBeLessThan(species.canopyRadiusM);
  });
});

describe("tree shadows", () => {
  it("has a shorter shadow at noon than at 17:00", () => {
    const noon = shadowPolygon(spot, species, dateAtBangkok(12), 10);
    const late = shadowPolygon(spot, species, dateAtBangkok(17), 10);
    expect(noon).not.toBeNull();
    expect(late).not.toBeNull();

    const origin: [number, number] = [spot.lng, spot.lat];
    const noonCenter = ringCenter(noon!.coordinates[0]);
    const lateCenter = ringCenter(late!.coordinates[0]);
    expect(haversineMeters(origin, noonCenter)).toBeLessThan(haversineMeters(origin, lateCenter));
  });

  it("points the 17:00 shadow generally east", () => {
    const late = shadowPolygon(spot, species, dateAtBangkok(17), 10)!;
    const center = ringCenter(late.coordinates[0]);
    expect(center[0]).toBeGreaterThan(spot.lng);
    expect(Math.abs(center[0] - spot.lng)).toBeGreaterThan(Math.abs(center[1] - spot.lat));
  });

  it("returns null at night", () => {
    expect(shadowPolygon(spot, species, dateAtBangkok(0), 10)).toBeNull();
  });
});
