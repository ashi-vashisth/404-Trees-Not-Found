import { useEffect, useRef, useState } from "react";
import { Map, NavigationControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { missions } from "../fleet/missions";
import { BANGKOK_BOUNDS, bangkokCandidates, findCandidates, M2_PER_TREE, nameSites, type Candidate } from "./candidates";
import { addLabels, GLYPHS, OSM_TILES } from "./labels";
import { extractSite, saveCustomSurvey } from "./customSite";
import "./site.css";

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
const scoreColor = ["interpolate", ["linear"], ["get", "score"], 0, "#c9d6b3", 40, "#7fae5e", 70, "#2f6b3a", 100, "#173d22"] as const;

export function ThailandApp() {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const [found, setFound] = useState<Candidate[]>([]);
  const [zoom, setZoom] = useState(5.3);
  const [picked, setPicked] = useState<Candidate | null>(null);
  const foundRef = useRef<Candidate[]>([]);
  foundRef.current = found;

  useEffect(() => {
    if (!host.current) return;
    const map = new Map({ container: host.current, style, center: [100.9, 13.2], zoom: 5.3, attributionControl: { compact: true } });
    mapRef.current = map;
    map.addControl(new NavigationControl(), "top-right");
    let timer = 0;
    const search = () => {
      setZoom(map.getZoom());
      if (map.getZoom() < SEARCH_ZOOM) { setFound([]); (map.getSource("cands") as GeoJSONSource | undefined)?.setData(empty); return; }
      const b = map.getBounds();
      const [w, s2, e, n] = BANGKOK_BOUNDS;
      const overBangkok = b.getEast() > w && b.getWest() < e && b.getNorth() > s2 && b.getSouth() < n;
      // Below street zoom the live tiles lack small parks and buildings, so use the full-detail Bangkok sweep there.
      let list = map.getZoom() < 14 && overBangkok
        ? bangkokCandidates(b).sort((a, z) => z.score - a.score)
        : findCandidates(map, "osm", b);
      if (overBangkok && map.getZoom() >= 14) {
        // Keep a site's numbers the same at every zoom: reuse the Bangkok sweep's figures, keep the live outline.
        const swept = bangkokCandidates(b);
        list = list.map((c) => {
          const m = swept.find((x) => Math.abs(x.lng - c.lng) < 0.0004 && Math.abs(x.lat - c.lat) < 0.0004);
          return m ? { ...m, outline: c.outline, name: c.name } : c;
        }).sort((a, z) => z.score - a.score);
      }
      nameSites(map, "osm", list);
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
        "circle-color": ["interpolate", ["linear"], ["get", "best"], 0, "#9fbf86", 70, "#2f6b3a", 100, "#173d22"],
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
      map.addLayer({ id: "surveyed", type: "circle", source: "surveyed", paint: { "circle-radius": 7, "circle-color": "#f3f0e8", "circle-stroke-color": "#2f6b3a", "circle-stroke-width": 3 } });
      addLabels(map);
      // From country level, a click anywhere zooms to that city so its sites can be picked.
      map.on("click", (e) => {
        if (map.getZoom() >= SEARCH_ZOOM) return;
        if (map.queryRenderedFeatures(e.point, { layers: ["surveyed"] }).length) return; // handled below
        // Snap to the nearest city within ~120 km: at country zoom a pixel is several kilometres.
        const near = cities.map((c) => ({ c, d: Math.hypot(c.at[0] - e.lngLat.lng, c.at[1] - e.lngLat.lat) })).sort((a, b) => a.d - b.d)[0];
        map.flyTo({ center: near && near.d < 1.1 ? near.c.at : e.lngLat, zoom: 10.9, speed: 0.9, curve: 1.4 });
      });
      map.on("click", "clusters", async (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const z = await (map.getSource("cands") as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id);
        map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.min(z, map.getZoom() + 1.2), duration: 700 });
      });
      map.on("click", "points", (e) => {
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
  function surveyCandidate(c: Candidate) {
    const map = mapRef.current;
    if (!map) return;
    setSending(true);
    map.once("moveend", () => map.once("idle", () => {
      const site = extractSite(map, "osm", [c.lng, c.lat]);
      saveCustomSurvey(site, c.name ?? `Candidate ${c.kind.replace("_", " ")}`, `Impact score ${c.score}`);
      location.search = "?site=C";
    }));
    map.flyTo({ center: [c.lng, c.lat], zoom: 16, speed: 0.9, curve: 1.4 });
  }
  const fly = (at: [number, number], z = 10.9) => mapRef.current?.flyTo({ center: at, zoom: z, speed: 0.9, curve: 1.4 });
  const top = found.slice(0, 10);
  const totalTrees = found.reduce((s, c) => s + c.trees, 0);
  const totalArea = found.reduce((s, c) => s + c.areaM2, 0);
  const searching = zoom >= SEARCH_ZOOM;

  return <div className="site">
    <header className="site-head">
      <p className="wordmark"><span lang="th">ร่ม</span> Rom</p>
      <nav className="site-tabs" aria-label="Views">
        <a href="/" aria-current="page">Thailand</a>
        <a href="?site=R01">Drone surveys</a>
        <a href="?street">Street scan</a>
        <a href="?sponsor">Sponsor dashboard</a>
      </nav>
    </header>

    <aside className="report" aria-label="Where to plant">
      <header>
        <h1>Where should Thailand plant next?</h1>
        <p className="lede">{searching
          ? <><b>{fmt(found.length)} candidate sites</b> in view, room for about <b>{fmt(totalTrees)} trees</b> on {fmt(totalArea / 10_000)} ha of open ground.</>
          : <>Zoom into any town in Thailand. Rom finds open ground from OpenStreetMap and ranks it by impact.</>}</p>
        <p className="meta">Candidates are mapped open ground (parks, grass, meadows) that still needs a drone survey.</p>
      </header>

      <section>
        <h2>Jump to a city</h2>
        <div className="chips">{cities.map((c) => <button key={c.name} type="button" onClick={() => fly(c.at)}>{c.name}</button>)}</div>
      </section>

      {picked && <section className="picked">
        <h2>Selected site</h2>
        <p className="big">{picked.name ?? `Unnamed ${picked.kind.replace("_", " ")}`}</p>
        <dl className="figures">
          <dt>Impact score</dt><dd>{picked.score} / 100</dd>
          <dt>Open ground</dt><dd>{fmt(picked.areaM2)} m²</dd>
          <dt>Trees that could fit</dt><dd>≈ {fmt(picked.trees)}</dd>
          <dt>Buildings within 300 m{picked.estimated ? " (estimated; zoom in to count)" : ""}</dt><dd>{picked.estimated ? "≈" : ""}{fmt(picked.buildingsNear)}</dd>
          <dt>Nearest station or bus stop</dt><dd>{picked.transitM === null ? "none mapped" : `${fmt(picked.transitM)} m`}</dd>
          <dt>Heat exposure</dt><dd>next input</dd>
        </dl>
        <p className="meta">Heat is not in the score yet: the next input is satellite land-surface temperature, so the hottest blocks rank first.</p>
        <button type="button" className="primary send" disabled={sending} onClick={() => surveyCandidate(picked)}>
          {sending ? "Sending drones…" : "Send drones to survey this site"}</button>
        <p className="meta">Five drones map the 160 × 100 m block around it, then Rom plans the trees.</p>
      </section>}

      <section>
        <h2>{searching ? "Highest impact in view" : "Surveyed by drone"}</h2>
        {searching ? <ol className="plan">{top.map((c, i) =>
          <li key={c.id}><button type="button" aria-pressed={picked?.id === c.id} onClick={() => { setPicked(c); fly([c.lng, c.lat], Math.max(mapRef.current?.getZoom() ?? 14, 15)); }}>
            <i style={{ background: "#2f6b3a", opacity: 0.3 + c.score / 140 }} />
            <span>{i + 1}. {c.name ?? `Unnamed ${c.kind.replace("_", " ")}`}
              <small>{fmt(c.areaM2)} m² · ≈{fmt(c.trees)} trees · {c.estimated ? "≈" : ""}{fmt(c.buildingsNear)} buildings near{c.transitM !== null ? ` · transit ${fmt(c.transitM)} m` : ""}</small></span>
            <b>{c.score}</b></button></li>)}</ol>
          : <ol className="plan">{missions.map((m) =>
            <li key={m.id}><button type="button" onClick={() => openSurvey(m)}>
              <i style={{ background: "#2f6b3a" }} /><span>{m.title}<small>{m.district} · open the drone survey</small></span><b>›</b></button></li>)}</ol>}
      </section>

      <section className="method">
        <h2>How the impact score works</h2>
        <p>Score = 45% people (mapped buildings within 300 m, full marks at 60) + 35% room (trees that fit, full marks at 50) + 20% transit (a station or bus stop within 300 m scores full, none within 1.5 km scores zero). Trees that fit = open ground ÷ {M2_PER_TREE} m², the density our Lat Krabang drone survey found. All inputs come from OpenStreetMap, so it works anywhere in Thailand; heat and tree-cover layers are the next inputs to add.</p>
      </section>
    </aside>

    <main className="site-stage">
      <div className="site-map" ref={host} aria-label="Map of Thailand with candidate planting sites" />
      {!searching && <p className="scan-note">{zoom < 9 ? "Click near any city to zoom in to its candidate sites." : <>
        Candidate sites appear at neighbourhood zoom. <button type="button" className="primary" onClick={() => {
          const c = mapRef.current?.getCenter(); if (c) fly([c.lng, c.lat]); }}>Find sites here</button></>}</p>}
    </main>
  </div>;
}
