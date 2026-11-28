export interface Mission {
  id: string;
  district: string;
  title: string;
  terrain: "Street" | "Open land";
  from: [number, number];
  to: [number, number];
}
export const missions: Mission[] = [
  { id:"R01", district:"Pathum Wan", title:"Rama I Road", terrain:"Street", from:[100.53075,13.74584], to:[100.53215,13.74554] },
  { id:"R02", district:"Watthana", title:"Sukhumvit corridor", terrain:"Street", from:[100.5840,13.7220], to:[100.5853,13.7213] },
  { id:"R03", district:"Lat Krabang", title:"Lat Krabang meadow", terrain:"Open land", from:[100.7850,13.75211], to:[100.78634,13.75211] },
  { id:"R04", district:"Bang Khun Thian", title:"Southern parcel survey", terrain:"Open land", from:[100.4347,13.5890], to:[100.4366,13.5895] },
];
export function locationAt(mission: Mission, index: number): [number, number] {
  const fraction = (1 - Math.cos(Date.now()/7800 + index * 1.7))/2;
  return [mission.from[0]+(mission.to[0]-mission.from[0])*fraction, mission.from[1]+(mission.to[1]-mission.from[1])*fraction];
}
