import type {Mission} from "../fleet/missions";

interface Zone {
  name: string;
  width: number;
  length: number;
  status: "candidate" | "review" | "excluded";
  note: string;
}
const street: Zone[] = [
  {name:"Footpath verge",width:3,length:24,status:"candidate",note:"One planting row along the verge, leaving the pedestrian path open."},
  {name:"Utility corridor",width:3,length:16,status:"review",note:"Overhead wires cross this strip. Confirm clearance before counting any spaces."},
  {name:"Access passage",width:2,length:10,status:"excluded",note:"Keep this passage open for pedestrians and deliveries."},
];
const land: Zone[] = [
  {name:"Open parcel",width:18,length:24,status:"candidate",note:"The modeled parcel has room for several evenly spaced rows."},
  {name:"Drainage basin",width:12,length:16,status:"review",note:"Seasonal water could change the usable area. Check drainage on site."},
  {name:"Service track",width:16,length:4,status:"excluded",note:"Vehicle access runs through this strip. Leave it clear."},
];

export function surveyZones(terrain:Mission["terrain"]){
  return (terrain==="Street"?street:land).map(zone=>{
    // Each planting cell includes half-spacing margins on both ends.
    const slots=(spacing:number)=>Math.floor(zone.length/spacing)*
      (terrain==="Street"?1:Math.floor(zone.width/spacing));
    const capacity=zone.status==="candidate"?`${slots(6)}–${slots(4)} potential trees`:
      zone.status==="review"?"Needs a site check":"Keep clear";
    return {...zone,capacity};
  });
}
