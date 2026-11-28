import { useEffect, useMemo, useState } from "react";
import type { SurvivalCheck } from "../../../shared/types";
import { PhotoHealthCheck } from "./PhotoHealthCheck";
import { WarningPhoto } from "./WarningPhoto";
import { siteAerial } from "./siteAerial";
import { FramePreview } from "./FramePreview";
import { FieldHeader } from "./FieldHeader";
import { MONTHS, SITES, sampleTrees, type Tree } from "./plantedTrees";
import "./site.css";
import "./field.css";

const labels = { stressed: "Needs care", dead: "Inspect for replacement", alive: "Routine monitoring", unclear: "Needs inspection" };
const rank = { dead: 0, stressed: 1, unclear: 2, alive: 3 };
const latest = (tree: Tree) => tree.checks[tree.checks.length - 1];

type Visit = SurvivalCheck & { file: File };

function PhotoCheck({tree, onResult}: {tree: Tree; onResult: (check: Visit) => void}) {
  const [file, setFile] = useState<File | null>(null);
  return <><PhotoHealthCheck aerial={siteAerial(tree.site)} onSelect={setFile} onResult={(check, file)=>onResult({...check, file, spotId:tree.id})}/>
    {import.meta.env.VITE_FREE_DEMO !== "1" && <FramePreview aerial={siteAerial(tree.site)} file={file}/>}</>;
}

function SiteOverhead({site}: {site: string}) {
  const [failed, setFailed] = useState(false);
  return <figure className="site-overhead">
    {failed ? <p role="status">Site imagery could not load. <button onClick={()=>setFailed(false)}>Retry</button></p>
      : <img src={siteAerial(site)} alt={`Top-down satellite view of ${site}`} onError={()=>setFailed(true)}/>}
    <figcaption><strong>Overhead site view</strong> · {site}
      <small>Sample records locate trees by site. Imagery © Esri and its imagery providers.</small>
    </figcaption>
  </figure>;
}

export function TreeDoctor() {
  const registry = useMemo(sampleTrees, []);
  const [site, setSite] = useState(SITES[0][0]);
  const trees = useMemo(()=>registry.filter(t=>t.site===site),[registry,site]);
  const [count, setCount] = useState(0);
  const [running, setRunning] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [careOnly, setCareOnly] = useState(false);
  const [photos, setPhotos] = useState<Record<string, Visit>>({});
  useEffect(()=>{
    if (!running) return;
    if (count >= trees.length) { setRunning(false); return; }
    const timer = window.setTimeout(()=>setCount(n=>n+1),180);
    return ()=>window.clearTimeout(timer);
  },[running,count,trees.length]);
  const verdict = (t: Tree) => photos[t.id]?.verdict ?? latest(t).status;
  const scanned = trees.slice(0,count).sort((a,b)=>rank[verdict(a)] - rank[verdict(b)] || a.id.localeCompare(b.id));
  const needsCare = scanned.filter(t=>verdict(t)!=="alive");
  const shown = careOnly ? needsCare : scanned;
  const tree = shown.find(t=>t.id===selected) ?? shown[0];
  const result = tree && photos[tree.id];

  return <div className="site field-page doctor-page"><FieldHeader current="doctor"/>
    <main className="field-body">
      <header className="field-intro"><p className="district">Planted tree inspections</p><h1>Tree Doctor</h1>
        <p>Scan the latest sample check-ins, then select a tree to review its condition or inspect a photo.</p></header>
      <section className="doctor-controls"><label>Inspection site
        <select value={site} onChange={e=>{setSite(e.target.value);setRunning(false);setCount(0);setSelected(null);setCareOnly(false);}}>
          {SITES.map(([name])=><option key={name}>{name}</option>)}</select></label>
        <button className="primary" disabled={running} onClick={()=>{setCount(0);setSelected(null);setRunning(true);}}>
          {running ? "Scanning trees…" : count ? "Scan again" : "Scan planted trees"}</button>
        <div className="doctor-progress"><span>{running && count < trees.length ? `Checking ${trees[count].id} · ` : ""}{count} / {trees.length} checked</span><progress aria-label="Tree inspections" value={count} max={trees.length}/></div></section>
      <div className="doctor-grid"><section className="doctor-queue"><div className="doctor-summary"><div><strong>{count ? needsCare.length : "—"}</strong>Need attention</div>
        <div><strong>{count ? count-needsCare.length : "—"}</strong>Routine monitoring</div></div>
        <div className="queue-head"><h2>Care queue</h2><label><input type="checkbox" checked={careOnly} onChange={e=>setCareOnly(e.target.checked)}/> Needs attention only</label></div>
        {shown.length ? <ol className="doctor-list">{shown.map(t=><li key={t.id}><button aria-pressed={t.id===tree?.id} onClick={()=>setSelected(t.id)}>
          <span><b>{t.id}</b> <span lang="th">{t.species.thaiName}</span></span><span className={'condition '+verdict(t)}>{labels[verdict(t)]}</span></button></li>)}</ol> :
          <p className="meta">{count ? "No trees need attention among the records checked." : "Start the scan to build this site’s care queue."}</p>}
      </section><section className="doctor-detail">{tree ? <>
        <p className="district">{site} · {tree.id}</p><h2><span lang="th">{tree.species.thaiName}</span><em>{tree.species.latin}</em></h2>
        <p className={'condition '+verdict(tree)}>{labels[verdict(tree)]}</p>
        <SiteOverhead key={site} site={site}/>
        <h3>Observation and next action</h3><p>{result?.advice ?? latest(tree).note}</p>
        <p className="meta">{result ? "Uploaded photo · this visit" : MONTHS[latest(tree).month]+" · sample inspection record"}</p>
        {result ? <WarningPhoto file={result.file} treeId={tree.id}/> : latest(tree).symptom &&
          <details key={`reference-${tree.id}`} className="symptom-reference"><summary>View symptom reference photo</summary>
            <WarningPhoto symptom={latest(tree).symptom} treeId={tree.id}/>
          </details>}
        <PhotoCheck key={tree.id} tree={tree} onResult={check=>setPhotos(prev=>({...prev,[check.spotId]:check}))}/>
      </> : <><h2>Tree inspection</h2><p className="meta">Select a scanned tree to see its condition, care advice and photo check.</p></>}</section></div>
    </main></div>;
}
