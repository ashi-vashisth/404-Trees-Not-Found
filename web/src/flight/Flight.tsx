import {useEffect,useRef,useState} from "react";
import {missions,type Mission} from "../fleet/missions";
import {surveyZones} from "./zones";
import {createFlight} from "./world";
import "./flight.css";

export function Flight({mission=missions[2],onExit}:{mission?:Mission;onExit?:()=>void}={}) {
  const field=mission.terrain==="Open land";
  const host=useRef<HTMLDivElement>(null), tag=useRef<HTMLDivElement>(null);
  const flight=useRef<ReturnType<typeof createFlight>|null>(null);
  const [mode,setMode]=useState<"ready"|"running"|"paused"|"done">("ready");
  const [area,setArea]=useState(0);
  const [site,setSite]=useState(-1),[elapsed,setElapsed]=useState(0),[error,setError]=useState(false);
  useEffect(()=>{
    if(!host.current||!tag.current)return;
    try{
      flight.current=createFlight(host.current,(index,seconds,covered)=>{
        setArea(covered);
        setSite(index);setElapsed(seconds);
        if(seconds===21)setMode("done");
      },tag.current,mission.terrain,602+missions.indexOf(mission)*37);
      if(onExit){flight.current.start();setMode("running");}
    }catch{setError(true);}
    return ()=>flight.current?.dispose();
  },[mission,onExit]);
  const zones=surveyZones(mission.terrain);
  const zone=zones[site];
  function control(){
    if(mode==="running"){flight.current?.pause();setMode("paused");}
    else if(mode==="paused"){flight.current?.resume();setMode("running");}
    else{flight.current?.start();setMode("running");}
  }
  return <main className="flight">
    <div className="flight-world" ref={host}/>
    <header className="flight-head"><strong><span lang="th">ร่ม</span> Rom</strong><span>Swarm survey</span>{!onExit && <nav className="survey-nav" aria-label="Survey scenarios"><a aria-current={field?"page":undefined} href="?survey=field">Open parcel</a><a aria-current={!field?"page":undefined} href="?survey=street">Street verge</a><a href="?fleet=1">City fleet ↗</a></nav>}{onExit&&<button className="return-fleet" onClick={onExit}>← Bangkok fleet</button>}</header>
    <div ref={tag} className="flight-tag" hidden={!zone||mode==="done"}>{zone?.capacity}</div>
    <aside className="coverage-readout"><small>Candidate ground scanned</small><strong>{area} <span>m²</span></strong><div>5 aircraft · simulated survey</div></aside>
    <section className="flight-panel">
      <div className="flight-place">{mission.id} · {mission.district.toUpperCase()} · SIMULATION</div>
      <h1>{mode==="done"?"Planting capacity":mission.title}</h1>
      {error?<p>The 3D renderer could not start. Check WebGL support in this browser.</p>:
      mode==="ready"?<p>Launch five drones to measure planting space across three zones. Green marks candidate land, amber needs inspection, and red stays clear.</p>:
      mode==="done"?<><ol>{zones.map((item,i)=><li key={item.name}><small>0{i+1}</small>{item.name} · {item.capacity}</li>)}</ol>
        <p>Illustrative capacity at 4–6 m spacing. Only candidate zones count toward the estimate.</p></>:
      <p aria-live="polite">{zone ? <><strong>{zone.name}</strong> · {zone.width} × {zone.length} m<br/>{zone.note}
        {zone.status==="candidate" && " Estimate assumes 4–6 m spacing."}</> : "Watch each aircraft fill its survey lane."}</p>}
      <div className="flight-controls"><button disabled={error} onClick={control}>{mode==="ready"?"Start flight":mode==="running"?"Pause flight":mode==="paused"?"Resume flight":"Replay flight"}</button>
      <span>{String(elapsed).padStart(2,"0")} / 21 s</span></div>
      <progress value={elapsed} max={21} aria-label="Flight progress"/>
    </section>
  </main>;
}

export function SurveyDemo(){return <Flight mission={missions[new URLSearchParams(location.search).get("survey")==="street"?0:2]}/>;}
