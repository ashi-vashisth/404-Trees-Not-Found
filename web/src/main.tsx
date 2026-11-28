import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { ScanEvent, ScanStarted, Spot, Species, SpotsFile } from "../../shared/types";
import { cachedStreets, mockScan, previewScan, replayMock, sizeColors, sizeNames, sizes, species } from "./map/demo";
import { InfoCard } from "./map/InfoCard";
import { Map3D } from "./map/Map3D";
import "./style.css";

const mockMode = new URLSearchParams(window.location.search).get("mock") === "1";
type ScanPhase = "prepare" | "scan" | "review";
const scanSteps = [
  ["prepare", "Find photos"],
  ["scan", "Scan street"],
  ["review", "Review spots"],
] as const;

const emptyCounts = { large: 0, medium: 0, small: 0, none: 0 };

export function App({ sliders, survival, shadeHours }: {
  sliders?: ReactNode; survival?: ReactNode; shadeHours?: ReactNode;
}) {
  const [scan, setScan] = useState<ScanStarted | null>(mockMode ? mockScan : null);
  const [replay, setReplay] = useState(0);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [scanSpecies, setScanSpecies] = useState<Species[]>([]);
  const [progress, setProgress] = useState({ done: 0, total: mockMode ? mockScan.totalPoints : 0, status: "Preparing scan" });
  const [phase, setPhase] = useState<ScanPhase>("prepare");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startMock = useCallback(() => {
    setSpots([]);
    setSelectedId(null);
    setScanSpecies([]);
    setError(null);
    setProgress({ done: 0, total: mockScan.totalPoints, status: "Preparing scan" });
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
    setProgress({ done: file.spots.length, total: file.spots.length, status: "Scan complete" });
  }

  useEffect(() => {
    if (scan !== mockScan) return;
    let stop: (() => void) | undefined;
    function handleEvent(event: ScanEvent) {
      switch (event.type) {
        case "progress":
          setPhase(event.stage === "fetching" ? "prepare" : "scan");
          setProgress({ done: event.done, total: event.total, status: event.stage === "fetching" ? "Finding street photos" : "Scanning planting spots" });
          break;
        case "spot":
          setSpots((previous) => [...previous.filter((spot) => spot.id !== event.spot.id), event.spot]);
          break;
        case "no_photo":
          setProgress((previous) => ({ ...previous, status: "Skipped a point with no street photo" }));
          break;
        case "done":
          setPhase("review");
          setSpots(event.file.spots);
          setScanSpecies(event.file.species);
          setProgress((previous) => ({ ...previous, done: previous.total, status: "Scan complete" }));
          stop?.();
          break;
        case "error":
          setError(event.message);
          setProgress((previous) => ({ ...previous, status: "Scan stopped" }));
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
  const selected = spots.find((spot) => spot.id === selectedId);
  const lookup = new Map(species);
  scanSpecies.forEach((entry) => lookup.set(entry.id, entry));

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Street scan">
        <header className="brand"><div className="brand-mark" lang="th">ร่ม</div><div><h1>Rom</h1><p>Bangkok tree planner</p></div></header>
        <div className="sidebar-content">
          <section className="scan-summary">
            <span className="section-label">Street scan</span>
            <h2>{scan?.streetName ?? "Choose a demo street"}</h2>
            {scan && <div className="scan-progress">
              <ol className="scan-steps" aria-label="Scan steps">
                {scanSteps.map(([id, label], index) => (
                  <li key={id} aria-current={phase === id ? "step" : undefined}>
                    <span>{index + 1}</span>{label}
                  </li>
                ))}
              </ol>
              <div><span role="status">{progress.status}</span><span>{progress.done} / {progress.total}</span></div>
              <progress aria-label="Street scan progress" max={Math.max(1, progress.total)} value={progress.done} />
            </div>}
            {error && <p role="alert">{error}</p>}
            <div className="counts">
              {sizes.map((size) => <div key={size}><strong>{counts[size]}</strong><span><i style={{ background: sizeColors[size] }} />{sizeNames[size]}</span></div>)}
            </div>
          </section>
          <section className="demo-streets">
            <h3>Demo streets</h3>
            {mockMode ? <button className="scan-button" type="button" onClick={startMock}>Replay mock scan</button> :
              <a className="scan-button" href="?mock=1">Open mock demo</a>}
            {cachedStreets.map((file) => <button type="button" className="cached-button" key={file.streetId} onClick={() => showCached(file)}>{file.streetName}</button>)}
          </section>
          <div id="sliders-slot">{sliders}</div>
          <section className="ranked">
            <h3>Ranked planting spots <span>{spots.length}</span></h3>
            <p>{ranked.length ? "Choose a spot here or select a map pin to see why it ranked." : "Spots appear here as the scan runs."}</p>
            <ol>
              {ranked.map((spot) => <li key={spot.id}>
                <button type="button" aria-pressed={selectedId === spot.id} onClick={() => setSelectedId(spot.id)}>
                  <i style={{ background: sizeColors[spot.size] }} />
                  <span><strong>{spot.speciesId ? lookup.get(spot.speciesId)?.thaiName ?? spot.speciesId : "No tree recommended"}</strong>
                    <small>{spot.id} · {sizeNames[spot.size]}</small></span>
                  <b>{spot.priority}</b>
                </button>
              </li>)}
            </ol>
          </section>
          <div id="survival-slot">{survival}</div>
        </div>
      </aside>
      <main className="map-area">
        <Map3D scan={scan} spots={spots} selected={selectedId} flightProgress={flightProgress} scanning={scanning} onSelect={setSelectedId} onRequestScan={mockMode ? startMock : undefined} />
        <div className="map-caption">
          <span /> Bangkok, Thailand{scan === mockScan && <small>Simulated drone</small>}
        </div>
        {scan === mockScan && !selected && (
          <div className="map-scan-guide">
            <strong>{error ? "Scan stopped" : phase === "review" ? "Scan complete" : scanning ? "Drone scanning the street" : "Preparing the flight"}</strong>
            <span>{error ? "Replay the scan to try again." : phase === "review" ? "Select a pin to inspect the planting recommendation." : scanning ? "New pins mark assessed spots along the route." : "The scan starts when the street photos are ready."}</span>
          </div>
        )}
        {selected && <InfoCard spot={selected} species={lookup.get(selected.speciesId ?? "")} shade={shadeHours} onClose={() => setSelectedId(null)} />}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
