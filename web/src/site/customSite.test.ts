import type { Map } from "maplibre-gl";
import type { Geometry } from "geojson";
import { expect, it } from "vitest";
import { cellAssessor } from "../flight/geography";
import { extractSite } from "./customSite";

const center: [number, number] = [100.785, 13.752];
function ring(radius: number) {
  return [[-1,-1], [-1,1], [1,1], [1,-1], [-1,-1]].map(([x,y]) =>
    [center[0] + x * radius, center[1] + y * radius]);
}

function survey(layer: string, geometry: Geometry) {
  const map = { querySourceFeatures: (_: string, options: { sourceLayer: string }) =>
    options.sourceLayer === layer ? [{ properties: { class: "primary" }, geometry }] : [] };
  return cellAssessor(extractSite(map as unknown as Map, "osm", center));
}

it("keeps an enclosing park and excludes its interior courtyard", () => {
  const cell = survey("park", { type: "Polygon", coordinates: [ring(.006), ring(.00015).reverse()] });
  expect(cell(12, 30).verdict).toBe("candidate");
  expect(cell(12, 20).verdict).toBe("review");
});

it("includes a road that crosses the survey with both endpoints outside", () => {
  const cell = survey("transportation", { type: "LineString", coordinates: [
    [center[0] - .01, center[1]], [center[0] + .01, center[1]],
  ] });
  expect(cell(12, 20).verdict).toBe("blocked");
});
