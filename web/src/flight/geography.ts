import r01 from "./sites/R01.json";
import r02 from "./sites/R02.json";
import r03 from "./sites/R03.json";
import r04 from "./sites/R04.json";

export type Point = number[];
export interface Way {id:number;tags:Record<string,string|undefined>;points:Point[];holes?:Point[][]}
export interface Site {id:string;center:number[];ways:Way[]}
export const sites:Record<string,Site>={R01:r01,R02:r02,R03:r03,R04:r04};
export type Verdict="candidate"|"blocked"|"review";
export function category(w:Way){
  const t=w.tags;
  if(t.building&&t.building!=="no")return "building";
  if(t.natural==="water"||t.waterway||t.water)return "water";
  if(t.highway)return "road";
  if(t.railway)return "rail";
  if(["grass","meadow","greenfield"].includes(t.landuse??"")||t.natural==="grassland")return "open";
  if(t.landuse==="farmland"||t.landuse==="orchard")return "farm";
  if(t.natural==="wood"||t.landuse==="forest")return "wood";
  return "other";
}
export function closed(w:Way){const p=w.points,a=p[0],b=p[p.length-1];return p.length>3&&a[0]===b[0]&&a[1]===b[1];}
export function width(w:Way){
  const explicit=Number.parseFloat(w.tags.width??"");
  if(explicit>0)return explicit;
  if(category(w)==="water") return 5;
  if(category(w)==="rail") return 3;
  return ({primary:10,secondary:8,residential:5,service:4,footway:2,steps:2} as Record<string,number>)[w.tags.highway??""]??4;
}
export function height(w:Way){return Number.parseFloat(w.tags.height??"")||3*(Number.parseFloat(w.tags["building:levels"]??"")||3);}
function distance2(x:number,z:number,a:Point,b:Point){
  const dx=b[0]-a[0],dz=b[1]-a[1],length=dx*dx+dz*dz;
  const t=length?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/length)):0;
  return (x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2;
}
function inside(x:number,z:number,p:Point[]){
  let result=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const a=p[i],b=p[j];
    if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])result=!result;
  }
  return result;
}
export function groundAssessor(site:Site){
  const features=site.ways.map(w=>{
    const kind=category(w),polygon=closed(w)&&!["road","rail"].includes(kind);
    const rings = [w.points, ...(w.holes ?? [])];
    return {w,kind,polygon,rings,margin:polygon?0:width(w)/2};
  }).filter(f=>f.kind!=="other");
  return (x:number,z:number)=>{
    let verdict:Verdict="review",reason="No mapped evidence of plantable ground",roof=0;
    for(const {w,kind,polygon,rings,margin} of features){
      const covered=polygon&&inside(x,z,w.points)&&!w.holes?.some(hole=>inside(x,z,hole));
      // A cell touching a mapped obstruction is conservatively withheld.
      const near=rings.some(ring=>ring.some((b,i)=>i>0&&distance2(x,z,ring[i-1],b)<=(margin+Math.SQRT2*2)**2));
      if(kind==="open"){
        if(covered&&!near&&verdict==="review"&&reason.startsWith("No mapped")){verdict="candidate";reason="Mapped open ground; verify soil, clearance and permission";}
      }else if(covered||near){
        if(kind==="farm"){if(verdict!=="blocked"){verdict="review";reason="Mapped agricultural use; verify land use and permission";}}
        else if(kind==="wood"){if(verdict!=="blocked"){verdict="review";reason="Existing woodland; inspect canopy and ecology";}}
        else{
          verdict="blocked";reason="Mapped "+({road:"access or carriageway",rail:"rail corridor",water:"water feature",building:"building footprint"}[kind]);
          if(kind==="building"&&covered)roof=Math.max(roof,height(w));
        }
      }
    }
    return {x,z,verdict,reason,roof};
  }
}
export function cellAssessor(site:Site){
  const assess = groundAssessor(site);
  return (row:number,col:number) => ({ ...assess(-78+col*4,-48+row*4), row, col });
}
export function assessSite(site:Site){
  const classify=cellAssessor(site);
  return Array.from({length:1000},(_,i)=>classify(i%25,Math.floor(i/25)));
}
export type Cell=ReturnType<typeof assessSite>[number];
export const duration=21;
export function columnsBehind(x:number){return Math.floor(Math.max(0,Math.min(160,x+80))/4);}
