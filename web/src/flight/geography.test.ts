import {describe,it,expect} from "vitest";
import {sites,assessSite,columnsBehind} from "./geography";
describe("mapped full-boundary surveys",()=>{
  for(const [id,site] of Object.entries(sites))it(id+" accounts for the full footprint once",()=>{
    const cells=assessSite(site);
    expect(cells).toHaveLength(1000);
    expect(new Set(cells.map(c=>c.x+","+c.z)).size).toBe(1000);
    expect(cells.filter(c=>c.col<columnsBehind(80)).length*16).toBe(16000);
    expect(cells.filter(c=>c.col<columnsBehind(0))).toHaveLength(500);
  });
  it("preserves unknown ground and uses different evidence at each location",()=>{
    const signatures=Object.values(sites).map(s=>assessSite(s).map(c=>c.verdict).join());
    expect(new Set(signatures).size).toBe(4);
    expect(assessSite({id:"empty",center:[0,0],ways:[]}).every(c=>c.verdict==="review")).toBe(true);
  });
});

it("a mapped obstruction overrides an overlapping meadow regardless of feature order",()=>{
  const outline=[[-90,-60],[90,-60],[90,60],[-90,60],[-90,-60]];
  const meadow={id:1,tags:{landuse:"meadow"},points:outline};
  const road={id:2,tags:{highway:"primary"},points:[[-100,0],[100,0]]};
  for(const ways of [[road,meadow],[meadow,road]]){
    const cells=assessSite({id:"test",center:[0,0],ways});
    expect(cells.find(c=>c.z===0)?.verdict).toBe("blocked");
    expect(cells.find(c=>c.z===40)?.verdict).toBe("candidate");
  }
});
