import {useEffect,useRef,useState} from "react";
import {siamFile,species} from "../map/demo";
import {createFlight} from "./world";
import "./flight.css";

export function Flight() {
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
      },tag.current);
    }catch{setError(true);}
    return ()=>flight.current?.dispose();
  },[]);
  const spot=siamFile.spots[site];
  const verdict=(size:string)=>size==="none"?"Keep the footpath clear":size==="small"?"Plant a small tree":"Plant a broad-canopy tree";
  function control(){
    if(mode==="running"){flight.current?.pause();setMode("paused");}
    else if(mode==="paused"){flight.current?.resume();setMode("running");}
    else{flight.current?.start();setMode("running");}
  }
  return <main className="flight">
    <div className="flight-world" ref={host}/>
    <header className="flight-head"><strong><span lang="th">ร่ม</span> Rom</strong><span>Bangkok tree planner</span></header>
    <div ref={tag} className="flight-tag" hidden={!spot||mode==="done"}>{spot&&verdict(spot.size)}</div>
    <section className="flight-panel">
      <div className="flight-place">SIAM BTS · BANGKOK</div>
      <h1>{mode==="done"?"Flight report":"Rama I Road"}</h1>
      {error?<p>The 3D renderer could not start. Check WebGL support in this browser.</p>:
      mode==="ready"?<p>Fly a simulated street in 21 seconds. Inspect three planting sites from the drone’s perspective.</p>:
      mode==="done"?<ol>{siamFile.spots.map((s,i)=><li key={s.id}><small>0{i+1}</small>{verdict(s.size)}</li>)}</ol>:
      <p aria-live="polite">{spot?spot.reason.replace("In this scenario, a","A").replace("Simulated overhead","Overhead"):
        "Following the footpath to the next planting site."}</p>}
      {spot && mode!=="done" && spot.speciesId && <div className="flight-species">{species.get(spot.speciesId)?.thaiName} · {species.get(spot.speciesId)?.latin}</div>}
      <div className="flight-controls"><button disabled={error} onClick={control}>{mode==="ready"?"Start flight":mode==="running"?"Pause flight":mode==="paused"?"Resume flight":"Replay flight"}</button>
      <span>{String(elapsed).padStart(2,"0")} / 21 s</span></div>
      <progress value={elapsed} max={21} aria-label="Flight progress"/>
    </section>
  </main>;
}
