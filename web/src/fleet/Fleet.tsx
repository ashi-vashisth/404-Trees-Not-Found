import {lazy,Suspense,useEffect,useRef,useState} from "react";
import {missions,type Mission} from "./missions";
import {esriMap,googleMap,type FleetMap} from "./satellite";
import "./fleet.css";
const Flight=lazy(()=>import("../flight/Flight").then(m=>({default:m.Flight})));

function Overview({launch}:{launch:(mission:Mission)=>void}) {
  const host=useRef<HTMLDivElement>(null),map=useRef<FleetMap|null>(null);
  const [selected,setSelected]=useState<Mission|null>(null),[provider,setProvider]=useState("Loading imagery");
  const select=(m:Mission|null)=>{setSelected(m);map.current?.focus(m);};
  useEffect(()=>{
    let mounted=true;
    const element=host.current!;
    const key=import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    const browser=window as Window & { gm_authFailure?:()=>void };
    const previousAuthFailure=browser.gm_authFailure;
    let fallback=false;
    function useEsri(){
      if(!mounted||fallback)return;
      fallback=true;
      map.current?.dispose();
      try{
        map.current=esriMap(element,select,()=>{if(mounted)setProvider("Satellite imagery unavailable");});
        setProvider("Esri satellite");
      }catch{setProvider("Satellite imagery unavailable");}
    }
    async function setup(){
      if(!key){useEsri();return;}
      browser.gm_authFailure=useEsri;
      try{
        const instance=await googleMap(element,key,select);
        if(!mounted||fallback){instance.dispose();return;}
        map.current=instance;setProvider("Google satellite");
      }catch{useEsri();}
    }
    void setup();
    return ()=>{
      mounted=false;
      if(key && browser.gm_authFailure===useEsri)browser.gm_authFailure=previousAuthFailure;
      map.current?.dispose();map.current=null;
    };
  },[]);
  return <main className="fleet">
    <header><div className="fleet-brand"><b lang="th">ร่ม</b> Rom</div><div>Bangkok planting survey</div><small>SIMULATION</small></header>
    <aside><h1>Bangkok fleet</h1><p>Four simulated aircraft. Select one to move from the city view to its survey area.</p>
      <div className="fleet-list">{missions.map(m=><button key={m.id} aria-pressed={selected===m} onClick={()=>select(m)}>
        <small>{m.id} · {m.terrain}</small><strong>{m.title}</strong><span>{m.district}</span></button>)}</div>
    </aside>
    <section className="fleet-stage" aria-label="Bangkok satellite overview"><div ref={host} className="fleet-map"/>
      <div className="fleet-source">{provider}</div>
      {selected&&<article className="fleet-detail"><button className="fleet-back" onClick={()=>select(null)}>← All aircraft</button>
        <small>{selected.id} · {selected.district}</small><h2>{selected.title}</h2>
        <p>Illustrative {selected.terrain.toLowerCase()} scan · 3 assessment sites</p>
        <button className="fleet-launch" onClick={()=>launch(selected)}>Follow drone →</button>
        <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/@?api=1&map_action=map&basemap=satellite&center=${selected.from[1]},${selected.from[0]}&zoom=17`}>Google Maps ↗</a></article>}
    </section>
  </main>;
}
export function Fleet(){
 const [mission,setMission]=useState<Mission|null>(null);
 if(!mission)return <Overview launch={setMission}/>;
 return <Suspense fallback={<p>Loading survey scene…</p>}><Flight mission={mission} onExit={()=>setMission(null)}/></Suspense>;
}
