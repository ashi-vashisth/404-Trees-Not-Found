import { useEffect, useMemo, useState } from "react";
import type { FeatureCollection, Point } from "geojson";
import { missions } from "../fleet/missions";
import { sites, type Site, type Verdict } from "../flight/geography";
import { loadCustomSurvey } from "./customSite";
import { nearbyRoads, inspectRoad, type Road } from "./roadSegments";
import { SiteMap } from "./SiteMap";
import { treeLayers } from "./trees";
import "./site.css";

const emptyTrees = treeLayers([], new Date(), 0);
const labels: Record<Verdict,string> = {candidate:"Potential planting ground", blocked:"Mapped obstruction", review:"Needs inspection"};

export function RoadScan() {
  const [choices] = useState(()=>{
    const custom = loadCustomSurvey();
    return custom ? [custom,...missions] : missions;
  });
  const requested = new URLSearchParams(location.search).get("site");
  const mission = choices.find(m=>m.id===(requested ?? "R01"));
  if (!mission) return <p>Select a site on the <a href="/">Thailand map</a> to scan a nearby road.</p>;
  return <div className="site road-scan">
    <header className="site-head"><p className="wordmark">RootMap</p>
      <label>Survey site <select value={mission.id} onChange={e=>{location.search=`?street&site=${e.target.value}`;}}>
        {choices.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label>
      <a href="/">Thailand map</a><a href={`?site=${mission.id}`}>Site survey</a>{import.meta.env.VITE_FREE_DEMO !== "1" && <a href={`?street&photos=1&site=${mission.id}`}>Scan street photos</a>}
      <a href="?street&replay=1">Photo scan replay</a>
    </header>
    <SiteRoads key={mission.id} site={sites[mission.id]} title={mission.title}/>
  </div>;
}

function SiteRoads({site,title}:{site:Site;title:string}) {
  const roads = useMemo(()=>nearbyRoads(site),[site]);
  const [index,setIndex] = useState(0);
  if (!roads.length) return <aside className="report"><header><h1>{title}</h1><p>No road geometry is mapped within this survey window.</p></header><a href="/">Choose another map point</a></aside>;
  return <Scan key={roads[index].id} site={site} road={roads[index]} title={title} picker={
    <label className="road-picker">Road segment<select value={index} onChange={e=>setIndex(Number(e.target.value))}>
      {roads.map((r,i)=><option value={i} key={r.id}>{r.label} · {Math.round(r.distance)} m from site</option>)}</select></label>
  }/>;
}

function Scan({site,road,title,picker}:{site:Site;road:Road;title:string;picker:React.ReactNode}) {
  const scan=useMemo(()=>inspectRoad(site,road),[site,road]);
  const [fraction,setFraction]=useState(0);
  const [running,setRunning]=useState(true);
  const [mapReady,setMapReady]=useState(false);
  // A slow imagery server must not hold up checks against the local road geometry.
  useEffect(()=>{
    if (mapReady) return;
    const timer=window.setTimeout(()=>setMapReady(true),3500);
    return ()=>window.clearTimeout(timer);
  },[mapReady]);
  const complete=fraction>=1;
  useEffect(()=>{
    if (!mapReady || !running || complete) return;
    const duration=Math.max(6000,scan.stops.length*650);
    let last=performance.now();
    const timer=window.setInterval(()=>{
      const now=performance.now(),delta=(now-last)/duration;
      last=now;setFraction(f=>Math.min(1,f+delta));
    },150);
    return ()=>window.clearInterval(timer);
  },[mapReady,running,complete,scan]);
  const count=complete?scan.stops.length:Math.floor(fraction*(scan.stops.length-1))+(fraction>0?1:0);
  const checks=useMemo(()=>scan.stops.slice(0,count).flatMap(stop=>stop.sides),[scan,count]);
  const markers:FeatureCollection<Point>=useMemo(()=>({type:"FeatureCollection",features:checks.map(c=>({
    type:"Feature",properties:{verdict:c.verdict},geometry:{type:"Point",coordinates:c.at},
  }))}),[checks]);
  const last=count?scan.stops[count-1]:null;
  return <>
    <aside className="report"><header>
      <p className="district">{title} · OpenStreetMap</p><h1>{road.label}</h1>
      <p className="lede">{complete?"Road scan complete":!mapReady?"Preparing street map…":running?"Scanning the roadside":"Scan paused"}</p>
      <progress aria-label="Road scan progress" max={1} value={fraction}/>
      <p className="meta">{count} / {scan.stops.length} checkpoints · {Math.round(scan.length)} m route</p>
    </header><section>{picker}
      <button className="primary" onClick={()=>{if(complete){setFraction(0);setRunning(true);}else setRunning(!running);}}>
        {complete?"Restart scan":running?"Pause scan":"Resume scan"}</button></section>
      <section><h2>Roadside findings</h2><table className="sizes"><tbody>
        {(Object.keys(labels) as Verdict[]).map(k=><tr key={k}><th>{labels[k]}</th><td>{checks.filter(c=>c.verdict===k).length}</td></tr>)}
      </tbody></table><p className="meta">Each checkpoint samples both sides of the mapped road. Footpath width and overhead clearance need a field inspection.</p></section>
      {last && <section><h2>Latest checkpoint · {Math.round(last.metres)} m</h2>{last.sides.map((c,i)=><p key={i}><b>{i===0?"Left":"Right"}</b> · {c.reason}</p>)}</section>}
    </aside>
    <main className="site-stage"><SiteMap route={scan.path} flightPath={scan.path} spots={[]} layers={emptyTrees} selected={null}
      date={surveyDate} scanning={running&&!complete} progress={fraction} onSelect={()=>{}} roadChecks={markers} onMapReady={setMapReady}/></main>
  </>;
}
const surveyDate=new Date("2026-04-15T15:00:00+07:00");
