import {useEffect,useRef,useState} from "react";
import {missions,type Mission} from "../fleet/missions";
import {siamFile,species} from "../map/demo";
import {createFlight} from "./world";
import "./flight.css";

const fieldFindings=[
  {title:"Survey for planting",reason:"Open soil is visible in this scenario. Check soil depth and ownership before planting."},
  {title:"Check seasonal drainage",reason:"The scan crosses a shallow depression. Verify flood duration before choosing a species."},
  {title:"Keep vehicle access clear",reason:"A service track crosses this site. Keep planting outside the access corridor."},
];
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
  const spot=siamFile.spots[site];
  const verdict=(size:string)=>size==="none"?"Keep the footpath clear":size==="small"?"Plant a small tree":"Plant a broad-canopy tree";
  const finding=field?fieldFindings[site]?.title:spot&&verdict(spot.size);
  function control(){
    if(mode==="running"){flight.current?.pause();setMode("paused");}
    else if(mode==="paused"){flight.current?.resume();setMode("running");}
    else{flight.current?.start();setMode("running");}
  }
  return <main className="flight">
    <div className="flight-world" ref={host}/>
    <header className="flight-head"><strong><span lang="th">ร่ม</span> Rom</strong><span>Bangkok tree planner</span>{onExit&&<button className="return-fleet" onClick={onExit}>← Bangkok fleet</button>}</header>
    <div ref={tag} className="flight-tag" hidden={!spot||mode==="done"}>{finding}</div>
    <section className="flight-panel">
      <div className="flight-place">{mission.id} · {mission.district.toUpperCase()} · SIMULATION</div>
      <h1>{mode==="done"?"Flight report":mission.title}</h1>
      {error?<p>The 3D renderer could not start. Check WebGL support in this browser.</p>:
      mode==="ready"?<p>Follow this 21-second {field?"open-land":"street"} survey and inspect three sites from the drone’s perspective.</p>:
      mode==="done"?<ol>{siamFile.spots.map((s,i)=><li key={s.id}><small>0{i+1}</small>{field?fieldFindings[i].title:verdict(s.size)}</li>)}</ol>:
      <p aria-live="polite">{field&&site>=0?fieldFindings[site].reason:spot?spot.reason.replace("In this scenario, a","A").replace("Simulated overhead","Overhead"):
        "Flying to the next survey site."}</p>}
      {!field && spot && mode!=="done" && spot.speciesId && <div className="flight-species">{species.get(spot.speciesId)?.thaiName} · {species.get(spot.speciesId)?.latin}</div>}
      <div className="flight-controls"><button disabled={error} onClick={control}>{mode==="ready"?"Start flight":mode==="running"?"Pause flight":mode==="paused"?"Resume flight":"Replay flight"}</button>
      <span>{String(elapsed).padStart(2,"0")} / 21 s</span></div>
      <progress value={elapsed} max={21} aria-label="Flight progress"/>
    </section>
  </main>;
}
