import {useEffect,useRef,useState} from "react";
import {missions,type Mission} from "../fleet/missions";
import {surveyZones} from "./zones";
import {createFlight} from "./world";
import "./flight.css";

export function Flight({mission=missions[0],onExit}:{mission?:Mission;onExit?:()=>void}={}) {
  const field=mission.terrain==="Open land";
  const host=useRef<HTMLDivElement>(null), tag=useRef<HTMLDivElement>(null);
  const flight=useRef<ReturnType<typeof createFlight>|null>(null);
  const [mode,setMode]=useState<"ready"|"running"|"paused"|"done">("ready");
  const [site,setSite]=useState(-1),[elapsed,setElapsed]=useState(0),[error,setError]=useState(false);
  useEffect(()=>{
    if(!host.current||!tag.current)return;
    try{
      flight.current=createFlight(host.current,(index,seconds)=>{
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
    <header className="flight-head"><strong><span lang="th">ร่ม</span> Rom</strong><span>Bangkok tree planner</span>{onExit&&<button className="return-fleet" onClick={onExit}>← Bangkok fleet</button>}</header>
    <div ref={tag} className="flight-tag" hidden={!zone||mode==="done"}>{zone?.capacity}</div>
    <section className="flight-panel">
      <div className="flight-place">{mission.id} · {mission.district.toUpperCase()} · SIMULATION</div>
      <h1>{mode==="done"?"Planting capacity":mission.title}</h1>
      {error?<p>The 3D renderer could not start. Check WebGL support in this browser.</p>:
      mode==="ready"?<p>Follow this 21-second {field?"open-land":"street"} survey and follow five drones across three survey zones.</p>:
      mode==="done"?<><ol>{zones.map((item,i)=><li key={item.name}><small>0{i+1}</small>{item.name} · {item.capacity}</li>)}</ol>
        <p>Illustrative capacity at 4–6 m spacing. Only candidate zones count toward the estimate.</p></>:
      <p aria-live="polite">{zone ? <><strong>{zone.name}</strong> · {zone.width} × {zone.length} m<br/>{zone.note}
        {zone.status==="candidate" && " Estimate assumes 4–6 m spacing."}</> : "Five drones are sweeping the next planting zone."}</p>}
      <div className="flight-controls"><button disabled={error} onClick={control}>{mode==="ready"?"Start flight":mode==="running"?"Pause flight":mode==="paused"?"Resume flight":"Replay flight"}</button>
      <span>{String(elapsed).padStart(2,"0")} / 21 s</span></div>
      <progress value={elapsed} max={21} aria-label="Flight progress"/>
    </section>
  </main>;
}
