import { useEffect, useMemo, useState } from "react";
import SunCalc from "suncalc";
import type { Position, ScanEvent, ScanRequest, ScanStarted, Species, Spot, SpotsFile } from "../../../shared/types";
import { missions } from "../fleet/missions";
import { loadCustomSurvey } from "./customSite";
import sample from "./sample-street.json";
import { InfoCard } from "../map/InfoCard";
import { cachedStreets, sizeColors, sizeNames, species as catalog } from "../map/demo";
import { analyseSite, CO2_KG_PER_MATURE_TREE_YEAR, SHADE_DATE } from "./analysis";
import { placeTrees, treeLayers } from "./trees";
import { SiteMap } from "./SiteMap";
import "./site.css";


interface Street { id: string; name: string; point?: Position; events: ScanEvent[]; flightPath?: Position[] }

function eventsFor(file: SpotsFile): ScanEvent[] {
  const total = file.spots.length;
  return [
    { type: "progress", stage: "scanning", done: 0, total },
    ...file.spots.flatMap((spot, i): ScanEvent[] => [{ type: "spot", spot }, { type: "progress", stage: "scanning", done: i + 1, total }]),
    { type: "done", file },
  ];
}

const presetStreets: Street[] = [
  // Real streets scanned by the AI pipeline (data/cache), replayed offline. First, so the demo opens on real data.
  ...cachedStreets.map((file) => ({ id: file.streetId, name: `${file.streetName} (AI scan)`, events: eventsFor(file) })),
  ...missions.map(m => ({ id: m.id, name: m.title, point: m.from, events: [] })),
  // A's mock spots, placed on the real Sukhumvit footpath (OSM geometry) so the 3D scene lines up.
  { id: "sample", name: "Sukhumvit Road near BTS On Nut", events: sample.events as ScanEvent[], flightPath: sample.flightPath as Position[] },
];

const fmt = (n: number, digits = 0) => n.toLocaleString("en-GB", { maximumFractionDigits: digits, minimumFractionDigits: digits });
const clock = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
const compass = (deg: number) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];

export function SiteApp() {
  const [requested] = useState(() => new URLSearchParams(location.search).get("site"));
  const [streets] = useState<Street[]>(() => {
    if (import.meta.env.VITE_FREE_DEMO === "1" || new URLSearchParams(location.search).has("replay")) return presetStreets.filter(street => !street.point);
    const custom = requested === "C" ? loadCustomSurvey() : null;
    return custom ? [{ id: custom.id, name: custom.title, point: custom.from, events: [] }, ...presetStreets] : presetStreets;
  });
  const initial = streets.find(s => s.id === requested);
  if (import.meta.env.VITE_FREE_DEMO !== "1" && requested === "C" && !initial) return <p>Select a candidate on the <a href="/">Thailand map</a> to scan its street in this tab.</p>;
  return <StreetScan streets={streets} initial={initial ?? streets[0]} />;
}

function StreetScan({ streets, initial }: { streets: Street[]; initial: Street }) {
  const [street, setStreet] = useState(initial);
  const [run, setRun] = useState(1);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [title, setTitle] = useState(street.name);
  const [source, setSource] = useState("");
  const [issue, setIssue] = useState("");
  const [route, setRoute] = useState<Position[]>([]);
  const [noPhoto, setNoPhoto] = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 1 });
  const [phase, setPhase] = useState<"idle" | "scan" | "done" | "failed">("idle");
  const [selected, setSelected] = useState<string | null>(null);
  const [hour, setHour] = useState(15);
  const [years, setYears] = useState(10);
  const [fileSpecies, setFileSpecies] = useState<Species[]>([]);

  useEffect(() => {
    setSpots([]); setNoPhoto(0); setFileSpecies([]); setSelected(null);
    setProgress({ done: 0, total: 0 }); setRoute([]); setIssue("");
    setTitle(street.name); setPhase("scan");
    const apply = (event: ScanEvent) => {
      switch (event.type) {
        case "spot": setSpots(previous => [...previous.filter(s => s.id !== event.spot.id), event.spot]); break;
        case "no_photo": setNoPhoto(n => n + 1); break;
        case "progress": setProgress({ done: event.done, total: event.total }); break;
        case "error": setIssue(event.message); break;
        case "done":
          setSpots(event.file.spots); setFileSpecies(event.file.species);
          setProgress(previous => ({ ...previous, done: previous.total }));
          setPhase("done"); break;
      }
    };

    if (!street.point) {
      setSource(street.id === "sample" ? "Offline sample" : "Saved survey");
      setRoute(street.events.flatMap((e): Position[] => e.type === "spot" ? [[e.spot.lng, e.spot.lat]] : e.type === "no_photo" ? [[e.lng, e.lat]] : []));
      let index = 0, timer = 0;
      const next = () => {
        const event = street.events[index++];
        if (!event) return;
        apply(event);
        if (event.type !== "done") timer = window.setTimeout(next, event.type === "spot" ? 900 : 60);
      };
      next();
      return () => window.clearTimeout(timer);
    }

    const [lng, lat] = street.point;
    const request: ScanRequest = { lng, lat, maxLengthM: 800 };
    const controller = new AbortController();
    let stream: EventSource | undefined;
    setSource("Connecting to scan API");
    async function connect() {
      const response = await fetch("/api/scan", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request), signal: controller.signal });
      if (!response.ok) throw new Error("Scan API unavailable. Start the Python server or select the offline sample.");
      const result: ScanStarted = await response.json();
      if (controller.signal.aborted) return;
      setTitle(result.streetName || street.name); setRoute(result.line.coordinates);
      setProgress({ done: 0, total: result.totalPoints });
      setSource(result.cached ? "Saved survey from API" : "Scan API");
      stream = new EventSource(`/api/scan/${encodeURIComponent(result.scanId)}/events`);
      const receive = (message: Event) => {
        if (controller.signal.aborted) return;
        if (message instanceof MessageEvent) {
          try {
            const event: ScanEvent = JSON.parse(message.data);
            apply(event);
            if (event.type === "done") stream?.close();
            return;
          } catch { setIssue("The scan API sent an unreadable result."); }
        } else {
          setIssue(previous => previous || "The scan stream ended early. Retry this street.");
        }
        stream?.close(); setPhase("failed");
      };
      for (const type of ["progress", "spot", "no_photo", "done", "error"]) stream.addEventListener(type, receive);
    }
    connect().catch(() => {
      if (!controller.signal.aborted) {
        setSource("Scan API unavailable"); setPhase("failed");
        setIssue("Start the Python API and retry, or select the offline sample.");
      }
    });
    return () => { controller.abort(); stream?.close(); };
  }, [run, street]);

  const lookup = useMemo(() => {
    const m = new Map(catalog);
    fileSpecies.forEach((s) => m.set(s.id, s));
    return m;
  }, [fileSpecies]);

  const site = useMemo(() => analyseSite(spots, route.length > 1 ? route : spots.map((s) => [s.lng, s.lat]), lookup, years, noPhoto),
    [spots, route, lookup, years, noPhoto]);
  const trees = useMemo(() => placeTrees(site.spots, route), [site, route]);
  const date = useMemo(() => new Date(Date.UTC(2026, SHADE_DATE.month - 1, SHADE_DATE.day, Math.floor(hour) - 7, Math.round((hour % 1) * 60))), [hour]);
  const layers = useMemo(() => treeLayers(trees, date, years), [trees, date, years]);
  const center = route[Math.floor(route.length / 2)] ?? [100.6012, 13.7058];
  const sun = SunCalc.getPosition(date, center[1], center[0]);
  const sunAlt = (sun.altitude * 180) / Math.PI;
  const sunDir = ((sun.azimuth * 180) / Math.PI + 180 + 360) % 360;

  const ranked = [...site.spots].sort((a, b) => b.spot.priority - a.spot.priority);
  const selectedRow = site.spots.find((r) => r.spot.id === selected);
  const scanning = phase === "scan";

  const sizesOrder = ["large", "medium", "small", "none"] as const;
  const latest = spots.at(-1);

  return <div className="site">
    <header className="site-head">
      <p className="wordmark">RootMap</p>
      <label className="street-pick"><span>Street</span>
        <select value={street.id} onChange={(e) => { setStreet(streets.find((s) => s.id === e.target.value)!); setRun((r) => r + 1); }}>
          {streets.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.point ? "API" : "replay"}</option>)}
        </select>
      </label>
      <button type="button" className="primary" onClick={() => setRun((r) => r + 1)}>Restart scan</button>
      <a href="/">Thailand</a>
      <a href="?site=R01">Drone surveys</a>
      <a href="?sponsor">Sponsor dashboard</a>
    </header>

    <aside className="report" aria-label="Site analysis">
      <header>
        <p className="district">{source}</p>
        <h1>{title}</h1>
        {issue && <p role="alert">{issue}</p>}
        <p className="lede">{phase === "failed" ? "Scan incomplete." : scanning && !progress.total ? "Resolving the street…" : scanning
          ? <>Mapping point {progress.done} of {progress.total}.</>
          : <><b>{site.trees} trees</b> fit along the {fmt(site.assessedM)} m of footpath RootMap assessed. {site.plantable} of {site.assessed} points can take a tree.</>}</p>
        <p className="meta">{fmt(site.scannedM)} m scanned · {site.assessed} points with a street photo{site.noPhoto ? `, ${site.noPhoto} without` : ""}</p>
        <progress max={Math.max(1, progress.total)} value={progress.done} aria-label="Scan progress" />
      </header>

      <section>
        <h2>At year {years}</h2>
        <dl className="figures">
          <dt>Footpath shade, 09:00–17:00</dt><dd>{fmt(site.shadeHours)} tree-hours a day</dd>
          <dt>Canopy</dt><dd>{fmt(site.canopyM2)} m²</dd>
          <dt>CO₂ taken up (estimate)</dt><dd>{fmt(site.co2KgYear / 1000, 1)} t a year</dd>
          <dt>Native species</dt><dd>{Math.round(site.nativeShare * 100)}% of trees</dd>
          <dt>Points near a bus stop or station</dt><dd>{site.transitSpots}</dd>
        </dl>
      </section>

      <section>
        <h2>Tree size</h2>
        <div className="bar" role="img" aria-label="Points by tree size">
          {sizesOrder.map((s) => site.bySize[s] ? <i key={s} style={{ flex: site.bySize[s], background: sizeColors[s] }} /> : null)}
        </div>
        <table className="sizes">
          <thead><tr><th></th><th>Points</th><th>Trees</th></tr></thead>
          <tbody>{sizesOrder.map((s) => <tr key={s}>
            <th><i style={{ background: sizeColors[s] }} />{s === "none" ? "No tree" : sizeNames[s]}</th>
            <td>{site.bySize[s]}</td><td>{site.treesBySize[s]}</td></tr>)}</tbody>
        </table>
      </section>

      <section>
        <h2>What stops planting</h2>
        <table className="sizes">
          <tbody>{site.constraints.filter((c) => c.count).map((c) =>
            <tr key={c.label}><th>{c.label}</th><td>{c.count} of {site.assessed}</td></tr>)}</tbody>
        </table>
      </section>

      <section>
        <h2>Species</h2>
        <table className="sizes">
          <tbody>{site.speciesMix.map(({ species: s, trees: n }) =>
            <tr key={s.id}><th><span lang="th">{s.thaiName}</span> <em>{s.latin}</em>{!s.native && " (non-native)"}</th><td>{n}</td></tr>)}</tbody>
        </table>
      </section>

      <section>
        <h2>Plant in this order</h2>
        <ol className="plan">{ranked.map((r) =>
          <li key={r.spot.id}><button type="button" aria-pressed={selected === r.spot.id} onClick={() => setSelected(r.spot.id)}>
            <i style={{ background: sizeColors[r.spot.size] }} />
            <span>{r.species ? <><span lang="th">{r.species.thaiName}</span> × {r.trees}</> : "No tree"}
              <small>{r.trees ? `${sizeNames[r.spot.size]} · ${r.spot.conditions.pavementWidthM} m pavement` : reasonShort(r.spot)}</small></span>
            <b>{r.spot.priority}</b></button></li>)}</ol>
      </section>

      <section className="method">
        <h2>Method</h2>
        <p>Each point covers the footpath around it, up to 25 m, the scan's sample spacing. Trees stand one mature crown apart, at least 6 m. Shadows use the sun over Bangkok on 15 April. CO₂ uses {CO2_KG_PER_MATURE_TREE_YEAR} kg a year per mature tree, scaled by crown size. Species sizes are approximate and need checking with the BMA and MEA.</p>
      </section>
    </aside>

    <main className="site-stage">
      <SiteMap route={route} flightPath={street.flightPath ?? route} spots={spots} layers={layers} selected={selected} date={date}
        scanning={scanning} progress={progress.done / Math.max(1, progress.total)} onSelect={setSelected} />

      {scanning && progress.total > 0 && <p className="scan-note" role="status">4 drones mapping · point {progress.done} of {progress.total}
        {latest && <> · last point: {latest.size === "none" ? "no tree" : `${sizeNames[latest.size].toLowerCase()} tree`}, {latest.conditions.pavementWidthM ?? "unknown"} m pavement</>}</p>}

      <div className="sim" aria-label="Shade simulation">
        <label htmlFor="hour">Time <output>{clock(hour)}</output></label>
        <input id="hour" type="range" min={6} max={18.5} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} />
        <label htmlFor="years">Tree age <output>{years} years</output></label>
        <input id="years" type="range" min={0} max={15} step={1} value={years} onChange={(e) => setYears(Number(e.target.value))} />
        <p>15 April. {sunAlt > 0 ? `Sun ${fmt(sunAlt)}° up in the ${compass(sunDir)}; shadows fall ${compass((sunDir + 180) % 360)}.` : "Sun below the horizon."}</p>
      </div>

      {selectedRow && <InfoCard spot={selectedRow.spot} species={selectedRow.species} onClose={() => setSelected(null)} shade={
        <div className="spot-analysis">
          <h3>This stretch</h3>
          <dl>
            <dt>Trees</dt><dd>{selectedRow.trees ? `${selectedRow.trees} in ${fmt(selectedRow.stretchM)} m` : "None"}</dd>
            {selectedRow.spacingM && <><dt>Spacing</dt><dd>{selectedRow.spacingM} m</dd></>}
            {selectedRow.species && <><dt>Mature size</dt><dd>{selectedRow.species.matureHeightM} m tall, {selectedRow.species.canopyRadiusM * 2} m crown</dd></>}
            <dt>Footpath shade</dt><dd>{selectedRow.shadeHours} of 8 hours at year {years}</dd>
            <dt>Canopy at year {years}</dt><dd>{fmt(selectedRow.canopyM2)} m²</dd>
            <dt>CO₂ (estimate)</dt><dd>{fmt(selectedRow.co2KgYear)} kg a year</dd>
          </dl>
        </div>} />}
    </main>
  </div>;
}

function reasonShort(spot: Spot) {
  const c = spot.conditions;
  if (c.pavementWidthM !== null && c.pavementWidthM < 1.5) return `${c.pavementWidthM} m pavement, too narrow`;
  if (c.driveway) return "driveway";
  if (c.pavementWidthM === null) return "pavement width unknown";
  return "not suitable";
}
