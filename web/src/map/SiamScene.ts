import type { Feature, Polygon } from "geojson";
import type { StyleSpecification } from "maplibre-gl";

// A hand-built street diorama. Local metres follow the axis of Rama I.
const parts: Feature<Polygon>[] = [];
function point(x: number, y: number) {
  return [100.53143 + (x * .976 + y * .218) / 108080,
    13.74569 + (-x * .218 + y * .976) / 110600];
}
function prism(outline: number[][], base: number, height: number, color: string) {
  const ring = outline.map(([x, y]) => point(x, y));
  parts.push({ type: "Feature", properties: { base, height, color },
    geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } });
}
function box(x: number, y: number, width: number, depth: number, base: number, top: number, color: string) {
  const w = width / 2, d = depth / 2;
  prism([[x-w,y-d],[x+w,y-d],[x+w,y+d],[x-w,y+d]], base, top, color);
}

box(0, 0, 214, 95, 0, 2, "#47645e");
box(0, 0, 212, 93, 2, 2.2, "#c8c5aa");
box(0, -11, 211, 17, 2.2, 2.3, "#46535b");
for (let x = -97; x <= 97; x += 12) box(x,-11,6,.36,2.3,2.42,"#fff2c9");
for (let y = -18; y <= -4; y += 2) box(46,y,4,.9,2.3,2.45,"#f7eaca");

const facades = ["#daa37f","#dfc699","#9db9b8","#bfa5a6"];
for (let i = 0; i < 8; i++) {
  const x = -91 + 26*i, h = 12 + (i*7)%13;
  box(x,27,22,20,2.2,h,facades[i%4]);
  box(x,27,23,21,h,h+.8,"#e9e0c6");
  box(x,15.5,21,4,5.3,5.9,i%2 ? "#bd715e" : "#5c9089");
  for (const dx of [-6,0,6]) {
    box(x+dx,16.9,4,.4,2.4,5,"#354f53");
    for(let z=8; z<h-2; z+=4) box(x+dx,16.9,3.8,.4,z,z+2,"#577378");
  }
}
// Elevated transit deck, rails, and a three-car train.
for (const x of [-83,-43,-3,37,77]) box(x,-33,4,4,2,12,"#a5afa8");
box(0,-33,208,9,12,14,"#aebcb5");
for (const y of [-35,-31]) box(0,y,208,.45,14,14.4,"#4e5e60");
for (const x of [-50,-31,-12]) {
  box(x,-33,18,4.3,14.4,18.3,"#f3dfc4");
  box(x,-30.8,17,.2,16,17.6,"#375364");
  box(x,-30.7,17,.22,15.2,15.65,"#c36c57");
}
// Utility clearance at site two and a narrow passage at site three.
for (const x of [-15,17]) box(x,3,.7,.7,2,11,"#826f5d");
for (const y of [2.5,3.4]) box(1,y,32,.2,10.8,11,"#374748");
box(78,4,15,5,2.2,5.6,"#b78169");
for (const x of [-92,-59,-31,33,93]) {
  box(x,8,.9,.9,2,6,"#796347");
  const crown = Array.from({length:8}, (_,i) => [x+3.2*Math.cos(i*Math.PI/4),8+3.2*Math.sin(i*Math.PI/4)]);
  prism(crown,5.5,9.5,"#6eab78");
}
export const siamStyle: StyleSpecification = {
  version: 8, sources: { site: { type: "geojson", data: {type:"FeatureCollection", features:parts} } },
  light: { anchor:"map", position:[1.2,205,38], intensity:.5 },
  layers: [
    {id:"background",type:"background",paint:{"background-color":"#192a30"}},
    {id:"siam-site",type:"fill-extrusion",source:"site",paint:{
      "fill-extrusion-color":["get","color"], "fill-extrusion-base":["get","base"],
      "fill-extrusion-height":["get","height"],
    }},
  ],
};
