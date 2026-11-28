import { expect, it } from "vitest";
import { sites } from "../flight/geography";
import { inspectRoad, nearbyRoads } from "./roadSegments";

it("uses each site's nearest road and samples both sides of its actual geometry",()=>{
  const starts = Object.values(sites).map(site=>{
    const [nearest]=nearbyRoads(site);
    const scan=inspectRoad(site,nearest);
    expect(scan.length).toBeGreaterThan(0);
    expect(scan.stops.at(-1)?.metres).toBeCloseTo(scan.length);
    for(const stop of scan.stops){
      expect(stop.sides[0].at).not.toEqual(stop.sides[1].at);
      expect(stop.sides.flatMap(s=>s.at).every(Number.isFinite)).toBe(true);
    }
    return scan.path[0].join(",");
  });
  expect(new Set(starts).size).toBe(4);
});

it("leaves an unmapped site empty",()=>{
  expect(nearbyRoads({id:"C",center:[100,13],ways:[]})).toEqual([]);
});
