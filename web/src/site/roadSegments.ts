import { bboxClip, lineString } from "@turf/turf";
import type { Position } from "../../../shared/types";
import { groundAssessor, width, type Site, type Way } from "../flight/geography";
import { toLngLat } from "./surveyPlan";

type XY = number[];
function distanceToCenter(a: XY, b: XY) {
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const t = Math.max(0, Math.min(1, -(a[0]*dx + a[1]*dz)/(dx*dx + dz*dz)));
  return Math.hypot(a[0]+t*dx, a[1]+t*dz);
}

export interface Road { way: Way; points: XY[]; id: string; label: string; distance: number }

export function nearbyRoads(site: Site): Road[] {
  const roads: Road[] = [];
  const seen = new Set<string>();
  for (const way of site.ways) {
    if (!way.tags.highway || way.points.length < 2) continue;
    const clipped = bboxClip(lineString(way.points), [-240,-240,240,240]).geometry;
    if (clipped.type !== "LineString" && clipped.type !== "MultiLineString") continue;
    const lines = clipped.type === "LineString" ? [clipped.coordinates] : clipped.coordinates;
    for (const [part, line] of lines.entries()) {
      const points = line.filter((p,i)=>!i || p[0]!==line[i-1][0] || p[1]!==line[i-1][1]);
      if (points.length < 2) continue;
      const key = JSON.stringify(points), reverse = JSON.stringify([...points].reverse());
      if (seen.has(key) || seen.has(reverse)) continue;
      seen.add(key);
      const distance = Math.min(...points.slice(1).map((p,i)=>distanceToCenter(points[i],p)));
      const label = way.tags["name:en"] || way.tags.name || `Mapped ${way.tags.highway}`;
      roads.push({way, points, label, id:`${way.id}-${part}`, distance});
    }
  }
  return roads.sort((a,b)=>a.distance-b.distance);
}

export function inspectRoad(site: Site, road: Road) {
  const assess = groundAssessor(site);
  const path: Position[] = road.points.map(([x,z])=>toLngLat(site.center,x,z));
  const lengths = road.points.slice(1).map(([x,z],i)=>Math.hypot(x-road.points[i][0],z-road.points[i][1]));
  const length = lengths.reduce((a,b)=>a+b,0);
  const offset = width(road.way)/2 + 4;
  let segment = 0, start = 0;
  const intervals = Math.max(1,Math.ceil(length/25));
  const stops = Array.from({length: intervals+1},(_,i)=>{
    const metres = length*i/intervals;
    while (segment < lengths.length-1 && metres > start+lengths[segment]) start += lengths[segment++];
    const [a,b] = road.points.slice(segment,segment+2);
    const dx=(b[0]-a[0])/lengths[segment], dz=(b[1]-a[1])/lengths[segment];
    const x=a[0]+(metres-start)*dx, z=a[1]+(metres-start)*dz;
    const sides = [-1,1].map(sign=>{
      const cell = assess(x-sign*dz*offset,z+sign*dx*offset);
      return { ...cell, at:toLngLat(site.center,cell.x,cell.z) };
    });
    return { metres, sides };
  });
  return { path, length, stops };
}
