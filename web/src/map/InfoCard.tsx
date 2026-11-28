import { useState, type ReactNode } from "react";
import type { Species, Spot } from "../../../shared/types";
import { photoUrl, sizeNames } from "./demo";

function SpotPhoto({ path, label }: { path: string; label: string }) {
  const [failed, setFailed] = useState(false);
  const url = photoUrl(path);
  return url && !failed ? <img className="spot-photo" src={url} alt={label} onError={() => setFailed(true)} /> :
    <div className="photo-placeholder">{label} unavailable</div>;
}

const distance = (value: number | null) => value === null ? "Unknown" : `${Math.round(value)} m`;

export function InfoCard({ spot, species, shade, onClose }: {
  spot: Spot; species?: Species; shade?: ReactNode; onClose: () => void;
}) {
  const { conditions } = spot;
  const streetView = new URL("https://www.google.com/maps/@");
  streetView.search = new URLSearchParams({
    api: "1", map_action: "pano", viewpoint: `${spot.lat},${spot.lng}`,
  }).toString();
  return (
    <article className="info-card" aria-label="Planting spot details">
      <header>
        <div><span className="spot-label">{sizeNames[spot.size]} · {spot.id}</span>
          <h2 lang={species ? "th" : undefined}>{species?.thaiName ?? (spot.speciesId ? "Species unavailable" : "No tree recommended")}</h2>
          {species && <i>{species.latin}</i>}
        </div>
        <button type="button" className="close" aria-label="Close spot details" onClick={onClose}>×</button>
      </header>
      <div className="card-content">
        <p className="priority"><strong>{spot.priority}</strong> / 100 planting priority</p>
        <h3>Why this recommendation?</h3>
        <p>{spot.reason.replace(/^\[MOCK\]\s*/, "")}</p>
        <h3>Site conditions</h3>
        <dl>
          <dt>Pavement width</dt><dd>{distance(conditions.pavementWidthM)}</dd>
          <dt>Overhead wires</dt><dd>{conditions.overheadWires ? "Yes" : "No"}</dd>
          <dt>Driveway</dt><dd>{conditions.driveway ? "Yes" : "No"}</dd>
          <dt>Flood risk</dt><dd>{conditions.floodRisk}</dd>
          <dt>Nearest bus stop</dt><dd>{distance(conditions.nearBusStopM)}</dd>
          <dt>Nearest station</dt><dd>{distance(conditions.nearStationM)}</dd>
        </dl>
        <SpotPhoto key={spot.streetPhoto} path={spot.streetPhoto} label="Street photo" />
        <a className="street-view-link" href={streetView.href} target="_blank" rel="noopener noreferrer">Open nearby Google Street View ↗</a>
        {spot.futureImage && <SpotPhoto key={spot.futureImage} path={spot.futureImage} label="Future illustration" />}
        <div id="shade-hours-slot">{shade}</div>
      </div>
    </article>
  );
}
