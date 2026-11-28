import {useEffect,useRef,useState} from "react";
import {missions,type Mission} from "../fleet/missions";
import {duration,type Cell,type Verdict} from "./geography";
import {createFlight} from "./world";
import "./flight.css";

const labels:Record<Verdict,string>={candidate:"Potential planting ground",blocked:"Mapped obstruction",review:"Needs inspection"};
export interface SurveyHooks {
  trees?:{x:number;z:number;species:import("../../../shared/types").Species}[];years?:number;date?:Date;
  onProgress?:(columns:number,done:boolean)=>void;
}
export function Flight({mission=missions[0],onExit,hooks={}}:{mission?:Mission;onExit?:()=>void;hooks?:SurveyHooks}={}) {
  const host=useRef<HTMLDivElement>(null);
  const flight=useRef<ReturnType<typeof createFlight>|null>(null);
  const [mode,setMode]=useState<"ready"|"running"|"paused"|"done">("ready");
  const [columns,setColumns]=useState(0),[elapsed,setElapsed]=useState(0),[error,setError]=useState(false);
  const [picked,setPicked]=useState<Cell|null>(null);
  const [counts,setCounts]=useState<Record<Verdict,number>>({candidate:0,blocked:0,review:0});
  const progressHook=useRef(hooks.onProgress);progressHook.current=hooks.onProgress;
  useEffect(()=>{
    if(!host.current)return;
    try{
      flight.current=createFlight(host.current,mission.id,(seconds,cols,areas)=>{
        setCounts(areas);
        setElapsed(seconds);setColumns(cols);if(seconds===duration)setMode("done");
        progressHook.current?.(cols,seconds===duration);
      },setPicked);
      if(onExit){flight.current.start();setMode("running");}
    }catch{setError(true);}
    return ()=>flight.current?.dispose();
  },[mission,onExit]);
  useEffect(()=>{flight.current?.setTrees(hooks.trees??[],hooks.years??10);},[hooks.trees,hooks.years,mission]);
  useEffect(()=>{if(hooks.date)flight.current?.setSun(hooks.date);},[hooks.date,mission]);
  function control(){
    if(mode==="running"){flight.current?.pause();setMode("paused");}
    else if(mode==="paused"){flight.current?.resume();setMode("running");}
    else{setPicked(null);flight.current?.start();setMode("running");}
  }
  return <main className="flight mapped-flight">
    <div className="flight-world" ref={host}/>
    <header className="flight-head"><strong><span lang="th">ร่ม</span> Rom</strong><span>Ground survey</span>
      {onExit?<button className="return-fleet" onClick={onExit}>← Bangkok fleet</button>:
        <nav className="survey-nav" aria-label="Survey locations">{missions.map(m=><a key={m.id} href={`?site=${m.id}`} aria-current={m.id===mission.id?"page":undefined}>{m.district}</a>)}<a href="?fleet=1">City fleet ↗</a></nav>}
    </header>
    <section className="flight-panel">
      {!hooks.onProgress && <div className="flight-place">{mission.district.toUpperCase()} · MAPPED SITE</div>}
      {hooks.onProgress ? <h2 className="scan-state">{mode==="ready"?"Ready for takeoff":mode==="running"?"Scanning the site":mode==="paused"?"Survey paused":"Survey complete"}</h2> : <h1>{mission.title}</h1>}
      <p>{error?"3D rendering is unavailable.":picked?picked.reason:mode==="ready"?"Simulate five drones surveying 1,000 cells of mapped ground.":"Select a colored cell to inspect the evidence behind its rating."}</p>
      <div className="flight-controls"><button disabled={error} onClick={control}>{mode==="ready"?"Start survey":mode==="running"?"Pause survey":mode==="paused"?"Resume survey":"Replay survey"}</button><span>{elapsed} / {duration} s</span></div>
      <progress value={columns} max={40} aria-label="Coverage"/>
    </section>
    <aside className="coverage-readout"><small>Surveyed area</small><strong>{(columns*400).toLocaleString()} <span>m²</span></strong>
      <ul>{(Object.keys(labels) as Verdict[]).map(k=><li key={k}><i className={k}/>{labels[k]} <b>{counts[k].toLocaleString()} m²</b></li>)}</ul>
      <small>{columns*25} / 1,000 cells</small>
    </aside>
    <footer className="mapcredits">Geometry © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · Imagery Esri, Vantor, Earthstar Geographics, GIS User Community</footer>
  </main>;
}
export function SurveyDemo(){
  const query=new URLSearchParams(location.search);
  const mission=missions.find(m=>m.id===query.get("site"))??missions[query.get("survey")==="field"?3:0];
  return <Flight mission={mission}/>;
}
