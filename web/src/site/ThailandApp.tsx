import { useEffect, useRef, useState } from "react";
import { Map, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { missions } from "../fleet/missions";
import { regionalSites, siteLabel, bangkokCandidates, findCandidates, M2_PER_TREE, nameSites, type Candidate } from "./candidates";
import { addLabels, GLYPHS, OSM_TILES } from "./labels";
import { extractSite, saveCustomSurvey } from "./customSite";
import "./site.css";
import { PhotoHealthCheck } from "./PhotoHealthCheck";

setWorkerUrl(workerUrl);

const SEARCH_ZOOM = 10.5; // city level; buildings are counted from zoom 14, estimated below
const cities: { name: string; at: [number, number] }[] = [
  { name: "Bangkok", at: [100.523, 13.745] },
  { name: "Chiang Mai", at: [98.985, 18.788] },
  { name: "Khon Kaen", at: [102.835, 16.43] },
  { name: "Nakhon Ratchasima", at: [102.1, 14.975] },
  { name: "Hat Yai", at: [100.474, 7.005] },
  { name: "Phuket", at: [98.389, 7.885] },
];

const otherCities = regionalSites.filter((s, i) => !cities.some(c => c.name === s.city)
  && regionalSites.findIndex(candidate => candidate.city === s.city) === i)
  .sort((a, b) => (a.city ?? "").localeCompare(b.city ?? ""));

const style: StyleSpecification = {
  version: 8, glyphs: GLYPHS,
  sources: {
    imagery: { type: "raster", tileSize: 256, maxzoom: 19,
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics" },
    osm: { type: "vector", url: OSM_TILES, attribution: "© OpenStreetMap contributors · OpenFreeMap" },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#1d2a2c" } },
    { id: "imagery", type: "raster", source: "imagery", paint: { "raster-saturation": -0.25 } },
    // Invisible layers so the map loads the OSM data the candidate search reads.
    ...(["landcover", "park", "landuse", "building", "water"] as const).map((layer) => ({
      id: `load-${layer}`, type: "fill" as const, source: "osm", "source-layer": layer, minzoom: 10, paint: { "fill-opacity": 0 } })),
    ...(["transportation", "waterway"] as const).map((layer) => ({
      id: `load-${layer}`, type: "line" as const, source: "osm", "source-layer": layer, minzoom: 10, paint: { "line-opacity": 0 } })),
    { id: "load-poi", type: "circle", source: "osm", "source-layer": "poi", minzoom: 10, paint: { "circle-opacity": 0, "circle-radius": 1 } },
  ],
};

const empty = { type: "FeatureCollection" as const, features: [] };
const fmt = (n: number) => Math.round(n).toLocaleString("en-GB");
const scoreColor = ["interpolate", ["linear"], ["get", "score"], 0, "#154c7c", 40, "#086c76", 70, "#007342", 100, "#06532e"] as const;

export function ThailandApp() {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [found, setFound] = useState<Candidate[]>([]);
  const [zoom, setZoom] = useState(5.3);
  const [picked, setPicked] = useState<Candidate | null>(null);
  const [point, setPoint] = useState<[number, number] | null>(null);
  const [dispatchError, setDispatchError] = useState("");
  const dispatching = useRef(false);
  const foundRef = useRef<Candidate[]>([]);
  foundRef.current = found;

  useEffect(() => {
    if (!host.current) return;
    let map: Map;
    try { map = new Map({ container: host.current, style, center: [100.9, 13.2], zoom: 5.3, attributionControl: { compact: true } }); } catch { setMapUnavailable(true); return; }
    mapRef.current = map;
    map.fitBounds([[97.4, 5.6], [105.65, 20.45]], {padding: 24, duration: 0});
    map.addControl(new NavigationControl(), "top-right");
    let timer = 0;
    let lastSearch = "";
    const search = () => {
      const z = map.getZoom(), b = map.getBounds();
      const key = [z, ...b.toArray().flat()].join(",");
      if (key === lastSearch || !map.getSource("cands")) return;
      lastSearch = key;
      setZoom(z);
      const regional = regionalSites.filter(c => b.contains([c.lng, c.lat]));
      const swept = z >= SEARCH_ZOOM ? bangkokCandidates(b) : [];
      const cached = [...regional, ...swept];
      let live = z >= SEARCH_ZOOM ? findCandidates(map, "osm", b) : [];
      if (z >= 14 && swept.length) {
        live = live.map(c => {
          const match = swept.find(s => Math.abs(s.lng-c.lng) < .0004 && Math.abs(s.lat-c.lat) < .0004);
          return match ? {...match, outline:c.outline, name:c.name || match.name} : c;
        });
      }
      const locations = new Set<string>();
      const sources = z < 14 ? [...cached, ...live] : [...live, ...regional];
      const list = sources.filter(c => {
        const location = `${c.lng.toFixed(4)},${c.lat.toFixed(4)}`;
        if (locations.has(location)) return false;
        locations.add(location);
        return true;
      }).sort((a, b) => b.score - a.score);
      if (z >= SEARCH_ZOOM) nameSites(map, "osm", list.filter(c => !c.city));
      setFound(list);
      (map.getSource("cands") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: list.map((c) => ({
        type: "Feature", properties: { id: c.id, score: c.score, trees: c.trees }, geometry: { type: "Point", coordinates: [c.lng, c.lat] } })) });
      (map.getSource("areas") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: list.filter((c) => c.outline.coordinates.length).map((c) => ({
        type: "Feature", properties: { score: c.score }, geometry: c.outline })) });
    };
    map.on("load", () => {
      map.addSource("areas", { type: "geojson", data: empty });
      map.addLayer({ id: "areas", type: "fill", source: "areas", minzoom: 14.5, paint: { "fill-color": scoreColor as never, "fill-opacity": 0.45 } });
      map.addLayer({ id: "areas-line", type: "line", source: "areas", minzoom: 14.5, paint: { "line-color": "#ffffff", "line-width": 1, "line-opacity": 0.8 } });
      map.addSource("cands", { type: "geojson", data: empty, cluster: true, clusterRadius: 46, clusterMaxZoom: 15.5,
        clusterProperties: { trees: ["+", ["get", "trees"]], best: ["max", ["get", "score"]] } });
      map.addLayer({ id: "clusters", type: "circle", source: "cands", filter: ["has", "point_count"], paint: {
        "circle-color": ["interpolate", ["linear"], ["get", "best"], 0, "#164c7c", 70, "#007342", 100, "#06532e"],
        "circle-radius": ["interpolate", ["linear"], ["get", "point_count"], 2, 16, 50, 30, 300, 44],
        "circle-stroke-color": "#ffffff", "circle-stroke-width": 2, "circle-opacity": 0.92 } });
      map.addLayer({ id: "cluster-count", type: "symbol", source: "cands", filter: ["has", "point_count"], layout: {
        "text-field": ["concat", ["to-string", ["get", "point_count"]], " sites"], "text-font": ["Noto Sans Bold"], "text-size": 12 },
        paint: { "text-color": "#ffffff" } });
      map.addLayer({ id: "points", type: "circle", source: "cands", filter: ["!", ["has", "point_count"]], paint: {
        "circle-color": scoreColor as never, "circle-radius": ["interpolate", ["linear"], ["get", "score"], 0, 6, 100, 13],
        "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 } });
      map.addLayer({ id: "point-score", type: "symbol", source: "cands", filter: ["!", ["has", "point_count"]], minzoom: 14, layout: {
        "text-field": ["to-string", ["get", "score"]], "text-font": ["Noto Sans Bold"], "text-size": 10 }, paint: { "text-color": "#ffffff" } });
      // The four sites already surveyed by drone.
      map.addSource("surveyed", { type: "geojson", data: { type: "FeatureCollection", features: missions.map((m) => ({
        type: "Feature", properties: { id: m.id, title: m.title }, geometry: { type: "Point", coordinates: m.from } })) } });
      map.addLayer({ id: "surveyed", type: "circle", source: "surveyed", paint: { "circle-radius": 7, "circle-color": "#adf500", "circle-stroke-color": "#007342", "circle-stroke-width": 3 } });
      addLabels(map);
      map.on("click", (event) => {
        if (dispatching.current || map.queryRenderedFeatures(event.point, { layers: ["surveyed", "clusters", "points"] }).length) return;
        const at: [number, number] = [event.lngLat.wrap().lng, event.lngLat.lat];
        setPicked(null); setDispatchError("");
        if (map.getZoom() < SEARCH_ZOOM) {
          setPoint(null);
          map.flyTo({ center: at, zoom: 12 });
        } else {
          setPoint(at);
        }
      });
      map.on("click", "clusters", async (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const z = await (map.getSource("cands") as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id);
        map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.min(z, map.getZoom() + 1.2), duration: 700 });
      });
      map.on("click", "points", (e) => {
        if (dispatching.current) return;
        setPoint(null); setDispatchError("");
        const id = e.features?.[0]?.properties?.id;
        setPicked(foundRef.current.find((c) => c.id === id) ?? null);
      });
      map.on("click", "surveyed", (e) => {
        const m = missions.find((x) => x.id === e.features?.[0]?.properties?.id);
        if (!m) return;
        if (map.getZoom() < SEARCH_ZOOM) map.flyTo({ center: m.from, zoom: 10.9, speed: 0.9, curve: 1.4 });
        else openSurvey(m);
      });
      for (const l of ["clusters", "points", "surveyed"]) {
        map.on("mouseenter", l, () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; });
      }
    });
    if (import.meta.env.DEV) {
      // Dev-only: sweep a bounding box at zoom 14 and collect every candidate (used to build the Bangkok file).
      (window as unknown as { romHarvest: (b: [number, number, number, number]) => Promise<unknown[]> }).romHarvest = async ([w, s2, e, n]) => {
        const all = new globalThis.Map<string, Candidate>();
        for (let lat = s2; lat <= n; lat += 0.035) for (let lng = w; lng <= e; lng += 0.05) {
          map.jumpTo({ center: [lng, lat], zoom: 14 });
          await new Promise<void>((r) => map.once("idle", () => r()));
          for (const c of findCandidates(map, "osm", map.getBounds())) all.set(`${c.lng.toFixed(4)},${c.lat.toFixed(4)}`, c);
        }
        return [...all.values()].map(({ outline: _o, ...c }) => ({ ...c, lng: +c.lng.toFixed(5), lat: +c.lat.toFixed(5), areaM2: Math.round(c.areaM2) }));
      };
    }
    map.on("idle", () => { window.clearTimeout(timer); timer = window.setTimeout(search, 150); });
    map.on("movestart", () => window.clearTimeout(timer));
    return () => { window.clearTimeout(timer); map.remove(); };
  }, []);

  // Glide down to the site on the map first, then open its 3D drone survey.
  function openSurvey(m: (typeof missions)[number]) {
    const map = mapRef.current;
    if (!map) { location.search = `?site=${m.id}`; return; }
    map.once("moveend", () => { location.search = `?site=${m.id}`; });
    map.flyTo({ center: m.from, zoom: 16.5, pitch: 45, speed: 0.7, curve: 1.5 });
  }
  // Send the drones: frame the site at street detail, read its OSM features, open the 3D survey.
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (!point || !mapRef.current) return;
    const marker = new Marker({color: "#007342"}).setLngLat(point).addTo(mapRef.current);
    return () => { marker.remove(); };
  }, [point]);

  function dispatch(at: [number, number], title: string, locality: string, road = false) {
    const map = mapRef.current;
    if (!map || dispatching.current) return;
    dispatching.current = true; setSending(true); setDispatchError("");
    function finish() {
      if (!map) return;
      const here = map.getCenter();
      try {
        if (Math.abs(here.lng-at[0]) > .0001 || Math.abs(here.lat-at[1]) > .0001)
          throw Error("The map moved. Select the site and try again.");
        const site = extractSite(map, "osm", at);
        if (!site.ways.length) throw Error("No mapped features loaded at this point. Retry or choose a nearby spot.");
        saveCustomSurvey(site, title, locality);
        location.search = road ? "?street&site=C" : "?site=C";
      } catch (error) {
        setDispatchError(error instanceof Error ? error.message : "Could not load this site.");
      } finally { dispatching.current = false; setSending(false); }
    }
    map.stop();
    map.flyTo({ center: at, zoom: 16, speed: 1.4 });
    if (map.loaded() && !map.isMoving()) finish();
    else map.once("idle", finish);
  }
  const fly = (at: [number, number], z = 10.9) => mapRef.current?.flyTo({ center: at, zoom: z, speed: 1.2 });
  function jumpTo(at: [number, number]) {
    setPicked(null); setPoint(null); setDispatchError(""); fly(at);
  }
  function selectSite(c: Candidate) {
    setPoint(null); setPicked(c); setDispatchError("");
    fly([c.lng, c.lat], 15);
  }
  const top = found.slice(0, 10);
  const totalTrees = found.reduce((s, c) => s + c.trees, 0);
  const totalArea = found.reduce((s, c) => s + c.areaM2, 0);
  const searching = zoom >= SEARCH_ZOOM;

  return <div className="site thailand-map">
    <header className="site-head">
      <p className="wordmark">RootMap</p>
      <nav className="site-tabs" aria-label="Views">
        <a href="/" aria-current="page">Thailand</a>
        <a href="?site=R01">Drone surveys</a>
        <a href="?street">Street scan</a>
        <a href="?sponsor">Sponsor dashboard</a>
        <a href="#tree-photo">Check a photo</a><a href="?doctor">Tree Doctor</a><a href="?field">Drone code</a>
      </nav>
    </header>

    <aside className="report planting-dashboard" aria-label="Where to plant">
      <header>
        <h1>Where should Thailand plant next?</h1>
        <p className="lede">{searching
          ? <><b>{fmt(found.length)} candidate sites</b> in view, room for about <b>{fmt(totalTrees)} trees</b> on {fmt(totalArea / 10_000)} ha of open ground.</>
          : <>Explore mapped survey sites across Thailand. Zoom into a town to find local candidates or choose your own point.</>}</p>
        <p className="meta">Candidates are mapped open ground (parks, grass, meadows) that still needs a drone survey.</p>
      </header>

      <section>
        <h2>Jump to a city</h2>
        <div className="chips">{cities.map((c) => <button key={c.name} type="button" onClick={() => jumpTo(c.at)}>{c.name}</button>)}
          <select aria-label="More survey cities" value="" onChange={event => {
            const site = otherCities.find(s => s.city === event.target.value);
            if (site) jumpTo([site.lng, site.lat]);
          }}><option value="">More cities…</option>{otherCities.map(s => <option key={s.city}>{s.city}</option>)}</select>
        </div>
      </section>

      {point && <section className="picked"><h2>Selected map point</h2>
        <p className="big">{point[1].toFixed(5)}°, {point[0].toFixed(5)}°</p>
        <button className="primary send" disabled={sending} onClick={()=>dispatch(point, "Map-point survey", `${point[1].toFixed(5)}°, ${point[0].toFixed(5)}°`)}>
          {sending ? "Sending drones…" : "Survey this point"}</button>
        <button disabled={sending} onClick={()=>dispatch(point, "Selected map point", `${point[1].toFixed(4)}°, ${point[0].toFixed(4)}°`, true)}>Scan a road here</button>
      </section>}
      {dispatchError && <p role="alert">{dispatchError}</p>}
      {picked && <section className="picked">
        <h2>Selected site</h2>
        <p className="big">{siteLabel(picked)}</p>
        <dl className="figures">
          <dt>Coordinates</dt><dd>{picked.lat.toFixed(5)}°, {picked.lng.toFixed(5)}°</dd>
          <dt>Impact score</dt><dd>{picked.score} / 100</dd>
          <dt>Open ground</dt><dd>{fmt(picked.areaM2)} m²</dd>
          <dt>Trees that could fit</dt><dd>≈ {fmt(picked.trees)}</dd>
          <dt>Buildings within 300 m{picked.estimated ? " (estimated; zoom in to count)" : ""}</dt><dd>{picked.estimated ? "≈" : ""}{fmt(picked.buildingsNear)}</dd>
          <dt>Nearest station or bus stop</dt><dd>{picked.transitM === null ? "none mapped" : `${fmt(picked.transitM)} m`}</dd>
          <dt>Heat exposure</dt><dd>next input</dd>
        </dl>
        <p className="meta">Heat is not in the score yet: the next input is satellite land-surface temperature, so the hottest blocks rank first.</p>
        <button type="button" className="primary send" disabled={sending} onClick={() => dispatch([picked.lng, picked.lat], siteLabel(picked), picked.city ?? `${picked.lat.toFixed(4)}°, ${picked.lng.toFixed(4)}°`)}>
          {sending ? "Sending drones…" : "Send drones to survey this site"}</button>
        <button disabled={sending} onClick={()=>dispatch([picked.lng, picked.lat], siteLabel(picked), picked.city ?? "Selected site", true)}>Scan a road here</button>
        <p className="meta">Five drones map the 160 × 100 m block around it, then RootMap plans the trees.</p>
      </section>}

      <div id="tree-photo"><PhotoHealthCheck /></div>

      <section>
        <h2>{searching ? "Highest impact in view" : "Regional survey sites"}</h2>
        <ol className="plan">{top.map((c, i) =>
          <li key={c.id}><button type="button" aria-pressed={picked?.id === c.id} onClick={() => selectSite(c)}>
            <i style={{ background: "#007342", opacity: 0.3 + c.score / 140 }} />
            <span>{i + 1}. {siteLabel(c)}
              <small>{fmt(c.areaM2)} m² · ≈{fmt(c.trees)} trees · {c.estimated ? "≈" : ""}{fmt(c.buildingsNear)} buildings near{c.transitM !== null ? ` · transit ${fmt(c.transitM)} m` : ""}</small></span>
            <b>{c.score}</b></button></li>)}</ol>
        {!found.length && searching && <p>Click a map point to survey the mapped ground around it.</p>}
      </section>

      <section className="method">
        <h2>How the impact score works</h2>
        <p>Score = 45% people (mapped buildings within 300 m, full marks at 60) + 35% room (trees that fit, full marks at 50) + 20% transit (a station or bus stop within 300 m scores full, none within 1.5 km scores zero). Trees that fit = open ground ÷ {M2_PER_TREE} m², the density our Lat Krabang drone survey found. All inputs come from OpenStreetMap, so it works anywhere in Thailand; heat and tree-cover layers are the next inputs to add.</p>
      </section>
    </aside>

    <main className="site-stage">
      <div className="site-map" ref={host} aria-label="Map of Thailand with candidate planting sites" />
      {mapUnavailable && <p className="scan-note" role="status">Map unavailable on this device. The tree photo check is available below.</p>}
      {!mapUnavailable && <p className="scan-note">{searching ? "Pick a marked site or click the map to survey a point." : zoom < 9 ? "Choose a regional survey spot or click anywhere to zoom in." : <>
        Candidate sites appear at neighbourhood zoom. <button type="button" className="primary" onClick={() => {
          const c = mapRef.current?.getCenter(); if (c) fly([c.lng, c.lat]); }}>Find sites here</button></>}</p>}
    </main>
  </div>;
}
