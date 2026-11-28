import { surveyZones } from "./zones";
import type { Mission } from "../fleet/missions";

export function createSweep(terrain: Mission["terrain"]) {
  const zones = surveyZones(terrain);
  const centerX = terrain === "Street" ? 6.75 : 5;
  const cells = zones.flatMap((zone, site) => Array.from({length: 50}, (_,index) => {
    const col = index % 5, row = Math.floor(index / 5);
    return { site, x:centerX + ((col+.5)/5-.5)*zone.width,
      z:-38*site + (.5-(row+.5)/10)*zone.length,
      width:zone.width/5, length:zone.length/10, seen:false };
  }));
  function position(time:number, aircraft:number) {
    const site=Math.min(2,Math.floor(time/7)), zone=zones[site], phase=time-site*7;
    const lane=(aircraft+.5)/5-.5;
    const street=terrain==="Street";
    const entry=(i:number)=>-38*i+(street ? lane*zones[i].length : zones[i].length*.5);
    const exit=(i:number)=>entry(i)-(street?0:zones[i].length);
    const x0=centerX+(street?-zone.width*.5:lane*zone.width);
    const x1=centerX+(street?zone.width*.5:lane*zone.width);
    const travel=Math.min(1,phase/2);
    const sweep=Math.max(0,Math.min(1,(phase-2)/4));
    const previousX=site?centerX+(street?zones[site-1].width*.5:lane*zones[site-1].width):centerX+lane*15;
    const previousZ=site?exit(site-1):22;
    return {site,active:phase>=2 && phase<=6,x:previousX+(x0-previousX)*travel+(x1-x0)*sweep,
      z:previousZ+(entry(site)-previousZ)*travel+(exit(site)-entry(site))*sweep};
  }
  function sample(time:number){
    for(let i=0;i<5;i++){
      const p=position(time,i);
      if(!p.active)continue;
      for(const c of cells)if(c.site===p.site && Math.abs(c.x-p.x)<=c.width*.55+.15 && Math.abs(c.z-p.z)<=c.length*1.05+.05)c.seen=true;
    }
  }
  let last=0;
  return {cells,position,update(time:number){
    if(time<last){cells.forEach(c=>c.seen=false);last=0;}
    for(let t=last+.04;t<time;t+=.04)sample(t);
    sample(time);last=time;
    return Math.round(cells.reduce((n,c)=>n+(c.seen&&zones[c.site].status==="candidate"?c.width*c.length:0),0));
  }};
}
