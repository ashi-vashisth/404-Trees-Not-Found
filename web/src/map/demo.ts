import type { Position, ScanEvent, ScanStarted, Species, SpotsFile, SpotSize } from "../../../shared/types";
import mockEvents from "../../../data/mock/events.jsonl?raw";
import mockFile from "../../../data/mock/spots.json";
import speciesFile from "../../../data/species.json";

export const sizes = ["large", "medium", "small", "none"] as const satisfies readonly SpotSize[];
export const sizeNames: Record<SpotSize, string> = {
  large: "Large", medium: "Medium", small: "Small", none: "No tree",
};
export const sizeColors: Record<SpotSize, string> = {
  large: "#168451", medium: "#f7d44b", small: "#ed8439", none: "#78838c",
};

const onNutEvents: ScanEvent[] = mockEvents.trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
export const siamDemo = new URLSearchParams(location.search).get("street") === "siam";

// A second illustrative corridor along Rama I, west of Siam BTS.
// Conditions and species recommendations are fictional demo scenarios.
const siamSites = [
  { lng: 100.53075, lat: 13.74584, size: "large", speciesId: "pradu", priority: 89, width: 4.2, wires: false, reason: "In this scenario, a wide footpath near the station has space for a broad canopy." },
  { lng: 100.53143, lat: 13.74569, size: "small", speciesId: "jik", priority: 62, width: 2.2, wires: true, reason: "Simulated overhead wires limit the planting height at this spot." },
  { lng: 100.53215, lat: 13.74554, size: "none", speciesId: null, priority: 0, width: 1.1, wires: false, reason: "The simulated pavement is too narrow to plant a tree and keep the path clear." },
] as const;
const siamFile: SpotsFile = {
  ...mockFile as SpotsFile, streetId: "demo-rama-i", streetName: "Rama I Road near Siam BTS",
  spots: siamSites.map((site, i) => ({
    id: `siam-00${i + 1}`, lng: site.lng, lat: site.lat, size: site.size,
    speciesId: site.speciesId, priority: site.priority, reason: site.reason, streetPhoto: "",
    conditions: { pavementWidthM: site.width, overheadWires: site.wires, driveway: false,
      floodRisk: "low", nearStationM: 180 - i * 55, nearBusStopM: null },
  })),
};
const siamEvents: ScanEvent[] = [{ type: "progress", stage: "scanning", done: 0, total: siamSites.length }];
siamFile.spots.forEach((spot, index) => siamEvents.push({ type: "spot", spot },
  { type: "progress", stage: "scanning", done: index + 1, total: siamSites.length }));
siamEvents.push({ type: "done", file: siamFile });
const events = siamDemo ? siamEvents : onNutEvents;
const fixture = siamDemo ? siamFile : mockFile as SpotsFile;
export const mockStreet = fixture.streetName;
export const species = new Map((speciesFile as Species[]).map((entry) => [entry.id, entry]));

const cachedFiles = import.meta.glob<SpotsFile>("../../../data/cache/*.json", {
  eager: true, import: "default",
});
export const cachedStreets = Object.values(cachedFiles).sort((a, b) => a.streetName.localeCompare(b.streetName));

export function previewScan(file: SpotsFile, cached: boolean): ScanStarted {
  // The mock and cache files carry ordered sample points. Use them as the
  // approximate corridor until the scan endpoint supplies actual road geometry.
  const coordinates: Position[] = (cached ? file.spots.map((spot) => [spot.lng, spot.lat] as Position) :
    events.flatMap((event): Position[] => {
      if (event.type === "spot") return [[event.spot.lng, event.spot.lat]];
      if (event.type === "no_photo") return [[event.lng, event.lat]];
      return [];
    }));
  const progress = events.find((event) => event.type === "progress");
  return {
    scanId: cached ? file.streetId : "mock",
    streetId: file.streetId,
    streetName: file.streetName,
    line: { type: "LineString", coordinates },
    totalPoints: cached ? coordinates.length : progress?.total ?? coordinates.length,
    cached,
  };
}

export const mockScan = previewScan(fixture, false);

export function replayMock(onEvent: (event: ScanEvent) => void) {
  let index = 0;
  let timer: number;
  let cancelled = false;
  function next() {
    const event = events[index++];
    if (event) onEvent(event);
    if (!cancelled && index < events.length) timer = window.setTimeout(next, 1000);
  }
  next();
  return () => {
    cancelled = true;
    window.clearTimeout(timer);
  };
}

const photos = import.meta.glob<string>("../../../data/{mock,cache,raw}/**/*.{jpg,jpeg,png,webp,avif}", {
  eager: true, query: "?url", import: "default",
});

export function photoUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return photos[`../../../${path.replace(/^\.\//, "")}`];
}
