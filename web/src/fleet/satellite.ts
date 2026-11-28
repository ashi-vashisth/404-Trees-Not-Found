import {Map as LibreMap, Marker, LngLatBounds, setWorkerUrl} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import {missions,locationAt,type Mission} from "./missions";
import {addLabels,GLYPHS} from "../site/labels";
setWorkerUrl(workerUrl);

export interface FleetMap { focus(m:Mission|null):void; dispose():void; }
export function esriMap(host:HTMLElement, select:(m:Mission)=>void, offline:()=>void):FleetMap {
  const tileUrl="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  const map=new LibreMap({container:host,center:[100.58,13.70],zoom:9.8,style:{
    version:8,glyphs:GLYPHS,sources:{imagery:{type:"raster",tiles:[tileUrl],tileSize:256,maxzoom:19,
      attribution:'Imagery © <a href="https://www.esri.com/">Esri</a>, Vantor, Earthstar Geographics and the GIS User Community'}},
    layers:[{id:"base",type:"background",paint:{"background-color":"#263b42"}},
      {id:"imagery",type:"raster",source:"imagery",paint:{"raster-saturation":-.32,"raster-brightness-max":.9}}]
  }});
  const bounds=new LngLatBounds();
  missions.forEach(m=>bounds.extend(m.from).extend(m.to));
  function overview(){map.fitBounds(bounds,{padding:{left:64,right:64,top:64,bottom:80},maxZoom:11,duration:600});}
  map.on("load",()=>{addLabels(map);map.addSource("routes",{type:"geojson",data:{type:"FeatureCollection",features:missions.map(m=>({
    type:"Feature",properties:{},geometry:{type:"LineString",coordinates:[m.from,m.to]}
  }))}});map.addLayer({id:"routes",type:"line",source:"routes",paint:{"line-color":"#aff0bc","line-width":3}});});
  map.on("error",e=>{if(e.error)offline();});
  overview();
  const markers=missions.map((m,i)=>{
    const el=document.createElement("button");el.type="button";el.className="fleet-marker";el.textContent=m.id;
    const icon=document.createElement("i");icon.className="fleet-aircraft";icon.setAttribute("aria-hidden","true");el.prepend(icon);
    el.setAttribute("aria-label","Select "+m.id+" "+m.title);el.onclick=()=>select(m);
    return new Marker({element:el}).setLngLat(locationAt(m,i)).addTo(map);
  });
  const tick=window.setInterval(()=>missions.forEach((m,i)=>markers[i].setLngLat(locationAt(m,i))),220);
  return {focus(m){if(m)map.flyTo({center:locationAt(m,missions.indexOf(m)),zoom:16.6,duration:1200});else overview();},
    dispose(){clearInterval(tick);markers.forEach(m=>m.remove());map.remove();}};
}

let googleReady:Promise<void>|undefined;
function loadGoogle(key:string) {
  if(!googleReady)googleReady=new Promise<void>((resolve,reject)=>{
    const w=window as Window & {romGoogleReady?:()=>void};
    const script=document.createElement("script");
    const timeout=window.setTimeout(()=>reject(new Error("Google Maps load timeout")),8000);
    w.romGoogleReady=()=>{clearTimeout(timeout);delete w.romGoogleReady;resolve();};
    script.onerror=()=>{clearTimeout(timeout);reject(new Error("Google Maps unavailable"));};
    script.src="https://maps.googleapis.com/maps/api/js?"+new URLSearchParams({key,callback:"romGoogleReady",loading:"async",v:"weekly"});
    document.head.appendChild(script);
  });
  return googleReady;
}
export async function googleMap(host:HTMLElement,key:string,select:(m:Mission)=>void):Promise<FleetMap> {
  await loadGoogle(key);
  const ll=([lng,lat]:[number,number])=>({lng,lat});
  const map=new google.maps.Map(host,{mapTypeId:"hybrid",center:ll([100.58,13.7]),zoom:10,streetViewControl:false,mapTypeControl:false,fullscreenControl:false});
  const bounds=new google.maps.LatLngBounds();
  const markers=missions.map((m,i)=>{
    bounds.extend(ll(m.from));bounds.extend(ll(m.to));
    const marker=new google.maps.Marker({map,position:ll(locationAt(m,i)),label:m.id,title:m.title});
    marker.addListener("click",()=>select(m));return marker;
  });
  const routes=missions.map(m=>new google.maps.Polyline({map,path:[ll(m.from),ll(m.to)],strokeColor:"#a8f4ae",strokeWeight:3}));
  map.fitBounds(bounds,60);
  const tick=window.setInterval(()=>missions.forEach((m,i)=>markers[i].setPosition(ll(locationAt(m,i)))),220);
  return {focus(m){if(m){map.panTo(ll(locationAt(m,missions.indexOf(m))));map.setZoom(17);}else map.fitBounds(bounds,60);},
    dispose(){clearInterval(tick);markers.forEach(m=>{google.maps.event.clearInstanceListeners(m);m.setMap(null);});routes.forEach(r=>r.setMap(null));google.maps.event.clearInstanceListeners(map);host.replaceChildren();}};
}
