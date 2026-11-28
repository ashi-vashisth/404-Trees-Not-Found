import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { ScanEvent, ScanStarted, Spot, Species, SpotsFile } from "../../shared/types";
import { siamDemo, cachedStreets, mockScan, previewScan, replayMock, sizeColors, sizeNames, sizes, species } from "./map/demo";
import { InfoCard } from "./map/InfoCard";
import { Map3D } from "./map/Map3D";
import "./style.css";

const mockMode = new URLSearchParams(window.location.search).get("mock") === "1";
type ScanPhase = "prepare" | "scan" | "review";

const emptyCounts = { large: 0, medium: 0, small: 0, none: 0 };

export function App({ sliders, survival, shadeHours }: {
  sliders?: ReactNode; survival?: ReactNode; shadeHours?: ReactNode;
}) {
  const [scan, setScan] = useState<ScanStarted | null>(mockMode ? mockScan : null);
  const [replay, setReplay] = useState(0);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [scanSpecies, setScanSpecies] = useState<Species[]>([]);
  const [progress, setProgress] = useState({ done: 0, total: mockMode ? mockScan.totalPoints : 0 });
  const [phase, setPhase] = useState<ScanPhase>("prepare");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startMock = useCallback(() => {
    setSpots([]);
    setSelectedId(null);
    setScanSpecies([]);
    setError(null);
    setProgress({ done: 0, total: mockScan.totalPoints });
    setPhase("prepare");
    setScan(mockScan);
    setReplay((previous) => previous + 1);
  }, []);

  function showCached(file: SpotsFile) {
    setPhase("review");
    setScan(previewScan(file, true));
    setSelectedId(null);
    setError(null);
    setSpots(file.spots);
    setScanSpecies(file.species);
    setProgress({ done: file.spots.length, total: file.spots.length });
  }

  useEffect(() => {
    if (scan !== mockScan) return;
    let stop: (() => void) | undefined;
    function handleEvent(event: ScanEvent) {
      switch (event.type) {
        case "progress":
          setPhase(event.stage === "fetching" ? "prepare" : "scan");
          setProgress({ done: event.done, total: event.total });
          break;
        case "spot":
          setSpots((previous) => [...previous.filter((spot) => spot.id !== event.spot.id), event.spot]);
          break;
        case "no_photo":
          break;
        case "done":
          setPhase("review");
          setSpots(event.file.spots);
          setScanSpecies(event.file.species);
          setProgress((previous) => ({ ...previous, done: previous.total }));
          stop?.();
          break;
        case "error":
          setError(event.message);
          stop?.();
          break;
      }
    }
    stop = replayMock(handleEvent);
    return stop;
  }, [scan, replay]);

  const scanning = scan === mockScan && phase === "scan" && !error;
  const flightProgress = progress.total ? progress.done / progress.total : 0;
  const ranked = [...spots].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  const counts = { ...emptyCounts };
  spots.forEach((spot) => counts[spot.size]++);
  const newestSpot = spots.at(-1);
  const selected = spots.find((spot) => spot.id === selectedId);
  const lookup = new Map(species);
  scanSpecies.forEach((entry) => lookup.set(entry.id, entry));

  const streetName = scan?.streetName.replace(/\s*\(MOCK\)$/i, "");
  const title = error ? "Scan stopped" : phase === "review" ? "Scan complete" :
    scanning ? "Scanning the street" : "Preparing the scan";
  const explanation = error ? "Replay the scan to try again." : phase === "review" ?
    "Select a map pin or a result to see what can be planted there." :
    "Follow the drone. Each new pin marks an assessed location.";

  return (
    <div className="app">
      <header className="workspace-header">
        <div className="brand">
          <div className="brand-mark" lang="th">ร่ม</div>
          <div><h1>Rom</h1><p>Bangkok tree planner</p></div>
        </div>
        <div className="workspace-street">
          <span>{scan === mockScan ? "Simulated street scan" : "Bangkok, Thailand"}</span>
          <strong>{streetName ?? "Explore the demo"}</strong>
        </div>
        {mockMode ? <button className="scan-button replay-button" type="button" onClick={startMock}>Replay scan</button> :
          <a className="scan-button replay-button" href="?mock=1&street=siam">Start demo</a>}
      </header>

      <aside className="sidebar" aria-label="Planting results">
        <div className="sidebar-content">
          <nav className="corridors" aria-label="Choose a demo corridor">
            <h2>Explore Bangkok</h2>
            <a href="?mock=1&street=siam" aria-current={mockMode && siamDemo ? "page" : undefined}>
              <strong>Siam</strong><span>Rama I · Daylight</span>
            </a>
            <a href="?mock=1" aria-current={mockMode && !siamDemo ? "page" : undefined}>
              <strong>On Nut</strong><span>Sukhumvit · Night</span>
            </a>
            <small className="preview-credit">Map previews · OpenFreeMap / OpenMapTiles · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a></small>
          </nav>
          <section className="scan-summary">
            <h2>Planting results</h2>
            <p>{spots.length ? <><strong>{spots.length}</strong> {spots.length === 1 ? "location" : "locations"} assessed</> : "Results appear as the scan runs."}</p>
            <ul className="counts" aria-label="Pin legend and tree sizes">
              {sizes.map((size) => (
                <li key={size}><i style={{ background: sizeColors[size] }} />
                  <span>{size === "none" ? "Unsuitable" : `${sizeNames[size]} tree`}</span><strong>{counts[size]}</strong>
                </li>
              ))}
            </ul>
          </section>
          <div id="sliders-slot">{sliders}</div>
          <section className="ranked">
            <h3>Ranked spots</h3>
            <p>{ranked.length ? "Highest planting priority first · Score out of 100" : "The highest-priority locations will appear first."}</p>
            <ol>
              {ranked.map((spot) => {
                const entry = spot.speciesId ? lookup.get(spot.speciesId) : undefined;
                return <li key={spot.id}>
                  <button type="button" aria-pressed={selectedId === spot.id} onClick={() => setSelectedId(spot.id)}>
                    <i style={{ background: sizeColors[spot.size] }} />
                    <span><strong>{spot.size === "none" ? "Unsuitable for a tree" : `${sizeNames[spot.size]} tree`}</strong>
                      <small>{entry ? <span lang="th">{entry.thaiName}</span> : spot.id}</small></span>
                    <b aria-label={`Priority ${spot.priority} out of 100`}>{spot.priority}</b>
                    <span className="result-chevron" aria-hidden="true">›</span>
                  </button>
                </li>;
              })}
            </ol>
          </section>
          <div id="survival-slot">{survival}</div>
          {cachedStreets.length > 0 && <section className="demo-streets">
            <h3>Saved scans</h3>
            {cachedStreets.map((file) => <button type="button" className="cached-button" key={file.streetId} onClick={() => showCached(file)}>{file.streetName}</button>)}
          </section>}
        </div>
      </aside>

      <main className="map-area" aria-label="Street scan map">
        <div className="map-viewport">
          <Map3D scan={scan} spots={spots} selected={selectedId} flightProgress={flightProgress} scanning={scanning} onSelect={setSelectedId} onRequestScan={mockMode ? startMock : undefined} />
          {selected && <InfoCard spot={selected} species={lookup.get(selected.speciesId ?? "")} shade={shadeHours} onClose={() => setSelectedId(null)} />}
        </div>
        {scan && <section className="map-scan-guide" aria-label="Scan status">
          <div className="scan-status">
            <div className="scan-status-row">
              <span className={scanning ? "status-light scanning" : "status-light"} aria-hidden="true" />
              <strong role="status">{title}</strong>
            </div>
            {scanning && newestSpot ? (
              <button type="button" className="latest-finding" onClick={() => setSelectedId(newestSpot.id)}>
                <span style={{ background: sizeColors[newestSpot.size] }} aria-hidden="true" />
                <strong>{newestSpot.size === "none" ? "Unsuitable for a tree" : `${sizeNames[newestSpot.size]} tree recommended`}</strong>
                <span className="finding-condition">
                  {newestSpot.conditions.pavementWidthM === null ? "Pavement width unknown" :
                    `${newestSpot.conditions.pavementWidthM} m pavement`}
                </span>
                <span aria-hidden="true">›</span>
              </button>
            ) : <p>{explanation}</p>}
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="scan-meter">
            <span className="scan-tally"><strong>{progress.done}</strong> / {progress.total} locations checked</span>
            <progress aria-label="Street scan progress" max={Math.max(1, progress.total)} value={progress.done} />
          </div>
        </section>}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
